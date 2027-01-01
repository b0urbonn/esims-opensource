import Foundation
import FoundationModels

struct StatusResponse: Encodable {
  let available: Bool
  let provider: String
  let model: String
  let reason: String?
  let contextSize: Int?
}

struct GenerateRequest: Decodable {
  let instructions: String?
  let prompt: String
  // Full eSIMS workspace (collection name -> records) the model may read through tools.
  let workspace: [String: [JSONValue]]?
  let context: String?
  let temperature: Double?
  let maxResponseTokens: Int?
}

struct GenerateResponse: Encodable {
  let ok: Bool
  let text: String?
  let error: String?
  // Changes the model prepared. The app applies them only after the teacher approves.
  var actions: [JSONValue]? = nil
}

func writeJson<T: Encodable>(_ value: T) {
  let encoder = JSONEncoder()
  if let data = try? encoder.encode(value),
     let text = String(data: data, encoding: .utf8) {
    print(text)
  } else {
    print("{\"ok\":false,\"error\":\"Failed to encode helper JSON response.\"}")
  }
}

func unavailabilityMessage(_ reason: SystemLanguageModel.Availability.UnavailableReason) -> String {
  switch reason {
  case .deviceNotEligible:
    return "This Mac does not support Apple Intelligence."
  case .appleIntelligenceNotEnabled:
    return "Apple Intelligence is turned off. Enable it in System Settings → Apple Intelligence & Siri."
  case .modelNotReady:
    return "Apple Intelligence on-device model is still downloading or preparing. Please try again shortly."
  @unknown default:
    return "Apple Intelligence is currently unavailable on this Mac."
  }
}

func isContextOverflow(_ error: Error) -> Bool {
  if let genErr = error as? LanguageModelSession.GenerationError, case .exceededContextWindowSize = genErr {
    return true
  }
  #if compiler(>=6.4) // LanguageModelError arrived with the macOS 27 SDK
  if #available(macOS 27.0, *), let modelErr = error as? LanguageModelError, case .contextSizeExceeded = modelErr {
    return true
  }
  #endif
  return false
}

func toolGuide(workspace: Workspace, context: String?) -> String {
  var guide = """
  You run fully on-device and can read the teacher's entire eSIMS workspace with readClass, readStudent and searchRecords. \
  Answer with the exact names and numbers you read.
  Collections for searchRecords: \(workspace.overview).
  You can also prepare changes with markAttendance, addAssessment, recordScores and addStudents. Call them only when the teacher asks you to change, record or add something. \
  They do not save anything: the teacher reviews and presses Apply. Never say something was already saved, added or marked. \
  For writing requests such as quiz questions, rubrics, messages or lesson plans, just write the text.
  """
  let screen = (context ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
  if !screen.isEmpty { guide += "\nCurrent screen: \(screen)" }
  return guide
}

func generate(
  model: SystemLanguageModel,
  instructions: String,
  prompt: String,
  collections: [String: [JSONValue]]?,
  context: String?,
  options: GenerationOptions
) async throws -> (text: String, actions: [JSONValue]) {
  guard let collections, !collections.isEmpty else {
    let session = instructions.isEmpty
      ? LanguageModelSession(model: model)
      : LanguageModelSession(model: model, instructions: instructions)
    return (try await session.respond(to: prompt, options: options).content, [])
  }

  // Tool output shares the on-device context window, so retry with a smaller budget before giving up on tools.
  let fullBudget = min(20000, Int(Double(model.contextSize) * 0.8))
  for total in [fullBudget, fullBudget / 2] {
    let workspace = Workspace(collections: collections, budget: OutputBudget(total), maxPerCall: max(1200, total * 6 / 10))
    let queue = ActionQueue()
    let tools: [any Tool] = [
      ReadClassTool(workspace: workspace),
      ReadStudentTool(workspace: workspace),
      SearchRecordsTool(workspace: workspace),
      MarkAttendanceTool(queue: queue),
      AddAssessmentTool(queue: queue),
      RecordScoresTool(queue: queue),
      AddStudentsTool(queue: queue),
    ]
    let guide = toolGuide(workspace: workspace, context: context)
    let combined = instructions.isEmpty ? guide : "\(instructions)\n\n\(guide)"
    do {
      let session = LanguageModelSession(model: model, tools: tools, instructions: combined)
      let text = try await session.respond(to: prompt, options: options).content
      return (text, queue.actions)
    } catch {
      if isContextOverflow(error) { continue }
      throw error
    }
  }

  let session = LanguageModelSession(
    model: model,
    instructions: "\(instructions)\n\nYou cannot read or change eSIMS data for this request. Do not claim that you did."
  )
  return (try await session.respond(to: prompt, options: options).content, [])
}

@main
struct AppleIntelligenceHelper {
  static func main() async {
    let args = CommandLine.arguments
    let mode = args.count > 1 ? args[1] : "--check"
    let model = SystemLanguageModel.default

    if mode == "--check" {
      switch model.availability {
      case .available:
        writeJson(StatusResponse(
          available: true,
          provider: "apple-intelligence",
          model: "Apple Intelligence (On-Device)",
          reason: nil,
          contextSize: model.contextSize
        ))
      case .unavailable(let reason):
        writeJson(StatusResponse(
          available: false,
          provider: "apple-intelligence",
          model: "Apple Intelligence (On-Device)",
          reason: unavailabilityMessage(reason),
          contextSize: nil
        ))
      }
      return
    }

    if mode == "--generate" {
      switch model.availability {
      case .unavailable(let reason):
        writeJson(GenerateResponse(ok: false, text: nil, error: unavailabilityMessage(reason)))
        return
      case .available:
        break
      }

      let stdinData = FileHandle.standardInput.readDataToEndOfFile()
      guard !stdinData.isEmpty else {
        writeJson(GenerateResponse(ok: false, text: nil, error: "Empty AI request payload."))
        return
      }

      guard let req = try? JSONDecoder().decode(GenerateRequest.self, from: stdinData) else {
        writeJson(GenerateResponse(ok: false, text: nil, error: "Invalid JSON request payload."))
        return
      }

      let cleanPrompt = req.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !cleanPrompt.isEmpty else {
        writeJson(GenerateResponse(ok: false, text: nil, error: "Prompt cannot be empty."))
        return
      }

      let cleanInstructions = (req.instructions ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

      do {
        let result = try await generate(
          model: SystemLanguageModel(guardrails: .permissiveContentTransformations),
          instructions: cleanInstructions,
          prompt: cleanPrompt,
          collections: req.workspace,
          context: req.context,
          options: GenerationOptions(temperature: req.temperature, maximumResponseTokens: req.maxResponseTokens)
        )
        writeJson(GenerateResponse(ok: true, text: result.text, error: nil, actions: result.actions))
      } catch let genErr as LanguageModelSession.GenerationError {
        switch genErr {
        case .exceededContextWindowSize:
          writeJson(GenerateResponse(
            ok: false,
            text: nil,
            error: "Prompt exceeded Apple Intelligence's on-device context limit. Try clearing chat history or asking a shorter question."
          ))
        case .guardrailViolation:
          writeJson(GenerateResponse(
            ok: false,
            text: nil,
            error: "Apple Intelligence safety guardrails declined this request. Try rephrasing your question."
          ))
        default:
          writeJson(GenerateResponse(
            ok: false,
            text: nil,
            error: "Apple Intelligence generation error: \(genErr.localizedDescription)"
          ))
        }
      } catch {
        writeJson(GenerateResponse(
          ok: false,
          text: nil,
          error: isContextOverflow(error)
            ? "Prompt exceeded Apple Intelligence's on-device context limit. Try clearing chat history or asking a shorter question."
            : "Apple Intelligence error: \(error.localizedDescription)"
        ))
      }
      return
    }

    writeJson(GenerateResponse(ok: false, text: nil, error: "Unknown mode: \(mode)"))
  }
}
