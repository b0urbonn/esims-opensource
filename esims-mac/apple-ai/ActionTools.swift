import Foundation
import FoundationModels

// MARK: - Agent actions
//
// These tools never change data. Each call is queued and returned to the app, which matches the
// names against the real records, shows the teacher what will happen, and applies it on approval.
// Lists are plain "a; b; c" strings because the small on-device model fills those most reliably.

final class ActionQueue: @unchecked Sendable {
  private let lock = NSLock()
  private var items: [JSONValue] = []

  func add(_ type: String, _ content: GeneratedContent, keys: [String]) {
    var fields: [String: JSONValue] = ["type": .string(type)]
    for key in keys {
      if let value = stringArgument(content, key)?.trimmingCharacters(in: .whitespacesAndNewlines), !value.isEmpty {
        fields[key] = .string(value)
      }
    }
    lock.lock()
    defer { lock.unlock() }
    let action = JSONValue.object(fields)
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    // The model sometimes repeats an identical call; keep one.
    let encoded = try? encoder.encode(action)
    if !items.contains(where: { (try? encoder.encode($0)) == encoded }) { items.append(action) }
  }

  var actions: [JSONValue] {
    lock.lock()
    defer { lock.unlock() }
    return items
  }
}

private let queuedReply = "Prepared. Nothing is saved until the teacher presses Apply. Do not call this again for the same request; tell the teacher to check it."

struct MarkAttendanceTool: Tool {
  typealias Arguments = GeneratedContent

  let queue: ActionQueue
  let name = "markAttendance"
  let description = "Prepares attendance for one class section on one date."

  var parameters: GenerationSchema {
    toolSchema(name: "MarkAttendanceArguments", description: description, properties: [
      ("section", "Section name such as BSIS 3A", String.self, false),
      ("date", "YYYY-MM-DD; omit for today", String.self, true),
      ("everyoneElse", "present, absent or excused for all students not listed below; omit to leave them as they are", String.self, true),
      ("absent", "Names of absent students separated by ;", String.self, true),
      ("excused", "Names of excused students separated by ;", String.self, true),
      ("present", "Names of present students separated by ;", String.self, true),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("markAttendance \(arguments.debugDescription)")
    queue.add("markAttendance", arguments, keys: ["section", "date", "everyoneElse", "absent", "excused", "present"])
    return queuedReply
  }
}

struct AddAssessmentTool: Tool {
  typealias Arguments = GeneratedContent

  let queue: ActionQueue
  let name = "addAssessment"
  let description = "Prepares a new quiz, activity, exam or other scored item for one class section."

  var parameters: GenerationSchema {
    toolSchema(name: "AddAssessmentArguments", description: description, properties: [
      ("section", "Section name such as BSIS 3A", String.self, false),
      ("category", "Grading category, for example Quiz, Activity or Major Exam", String.self, false),
      ("title", "Name of the item, for example Quiz 6", String.self, false),
      ("maxScore", "Highest possible score, a number", String.self, false),
      ("date", "YYYY-MM-DD; omit for today", String.self, true),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("addAssessment \(arguments.debugDescription)")
    queue.add("addAssessment", arguments, keys: ["section", "category", "title", "maxScore", "date"])
    return queuedReply
  }
}

struct RecordScoresTool: Tool {
  typealias Arguments = GeneratedContent

  let queue: ActionQueue
  let name = "recordScores"
  let description = "Prepares student scores for an existing or just prepared quiz, activity or exam."

  var parameters: GenerationSchema {
    toolSchema(name: "RecordScoresArguments", description: description, properties: [
      ("section", "Section name such as BSIS 3A", String.self, false),
      ("assessment", "Title of the quiz, activity or exam", String.self, false),
      ("scores", "Pairs of name=score separated by ; for example Juan Cruz=18; Ana Reyes=20", String.self, false),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("recordScores \(arguments.debugDescription)")
    queue.add("recordScores", arguments, keys: ["section", "assessment", "scores"])
    return queuedReply
  }
}

struct AddStudentsTool: Tool {
  typealias Arguments = GeneratedContent

  let queue: ActionQueue
  let name = "addStudents"
  let description = "Prepares new students to be added to one class section."

  var parameters: GenerationSchema {
    toolSchema(name: "AddStudentsArguments", description: description, properties: [
      ("section", "Section name such as BSIS 3A", String.self, false),
      ("students", "New students separated by ; each written as Last, First or First Last, optionally followed by | student number", String.self, false),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("addStudents \(arguments.debugDescription)")
    queue.add("addStudents", arguments, keys: ["section", "students"])
    return queuedReply
  }
}
