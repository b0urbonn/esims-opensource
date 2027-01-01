import Foundation
import FoundationModels

// MARK: - Generic JSON model for the workspace snapshot

enum JSONValue: Codable, Sendable {
  case null
  case bool(Bool)
  case number(Double)
  case string(String)
  case array([JSONValue])
  case object([String: JSONValue])

  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    if container.decodeNil() { self = .null }
    else if let value = try? container.decode(String.self) { self = .string(value) }
    else if let value = try? container.decode(Double.self) { self = .number(value) }
    else if let value = try? container.decode(Bool.self) { self = .bool(value) }
    else if let value = try? container.decode([JSONValue].self) { self = .array(value) }
    else if let value = try? container.decode([String: JSONValue].self) { self = .object(value) }
    else { throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unsupported JSON value") }
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
    case .null: try container.encodeNil()
    case .bool(let value): try container.encode(value)
    case .number(let value): try container.encode(value)
    case .string(let value): try container.encode(value)
    case .array(let value): try container.encode(value)
    case .object(let value): try container.encode(value)
    }
  }
}

func formatNumber(_ value: Double) -> String {
  if value.isFinite, value == value.rounded(), abs(value) < 1e15 { return String(Int64(value)) }
  return String(format: "%.4f", value).replacingOccurrences(of: #"\.?0+$"#, with: "", options: .regularExpression)
}

extension JSONValue {
  var scalarText: String? {
    switch self {
    case .string(let value): return value
    case .number(let value): return formatNumber(value)
    case .bool(let value): return value ? "true" : "false"
    default: return nil
    }
  }

  var doubleValue: Double? {
    if case .number(let value) = self { return value }
    return nil
  }

  /// Values found at a dotted path; arrays along the way are flattened.
  func values(at path: ArraySlice<Substring>) -> [JSONValue] {
    guard let head = path.first else {
      if case .array(let items) = self { return items }
      return [self]
    }
    switch self {
    case .object(let object):
      return object[String(head)]?.values(at: path.dropFirst()) ?? []
    case .array(let items):
      return items.flatMap { $0.values(at: path) }
    default:
      return []
    }
  }

  func values(at path: String) -> [JSONValue] {
    values(at: path.split(separator: ".")[...])
  }

  /// Lowercased searchable text. Nested object keys are included so ids used as map keys are findable.
  func searchText(includeKeys: Bool = false) -> String {
    var output = ""
    collectText(into: &output, includeKeys: includeKeys)
    return output.lowercased()
  }

  private func collectText(into output: inout String, includeKeys: Bool) {
    switch self {
    case .string, .number, .bool:
      output += (scalarText ?? "") + " "
    case .array(let items):
      for item in items { item.collectText(into: &output, includeKeys: includeKeys) }
    case .object(let object):
      for (key, value) in object {
        if includeKeys { output += key + " " }
        value.collectText(into: &output, includeKeys: true)
      }
    case .null:
      break
    }
  }
}

func searchTokens(_ text: String?) -> [String] {
  (text ?? "")
    .lowercased()
    .split(whereSeparator: { $0 == " " || $0 == "," || $0 == "\n" })
    .map(String.init)
}

func matches(_ haystack: String, tokens: [String]) -> Bool {
  tokens.allSatisfy { haystack.contains($0) }
}

// MARK: - Workspace

/// Shared character budget for tool output so a single answer stays inside the on-device context window.
final class OutputBudget: @unchecked Sendable {
  private let lock = NSLock()
  private var remaining: Int

  init(_ total: Int) { remaining = total }

  func take(_ wanted: Int) -> Int {
    lock.lock()
    defer { lock.unlock() }
    let granted = max(0, min(wanted, remaining))
    remaining -= granted
    return granted
  }

  func refund(_ amount: Int) {
    lock.lock()
    remaining += amount
    lock.unlock()
  }
}

final class Workspace: Sendable {
  let collections: [String: [JSONValue]]
  let budget: OutputBudget
  let maxPerCall: Int

  init(collections: [String: [JSONValue]], budget: OutputBudget, maxPerCall: Int) {
    self.collections = collections
    self.budget = budget
    self.maxPerCall = maxPerCall
  }

  var overview: String {
    collections.keys.sorted().map { "\($0) (\(collections[$0]?.count ?? 0))" }.joined(separator: ", ")
  }

  func resolve(_ requested: String) -> (name: String, records: [JSONValue])? {
    let wanted = requested.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    if let exact = collections.keys.first(where: { $0.lowercased() == wanted }) {
      return (exact, collections[exact] ?? [])
    }
    if let loose = collections.keys.sorted().first(where: { $0.lowercased().contains(wanted) || wanted.contains($0.lowercased()) }) {
      return (loose, collections[loose] ?? [])
    }
    return nil
  }

  func unknownCollection(_ requested: String) -> String {
    "No collection named \"\(requested)\". Available collections: \(overview)."
  }

  /// Applies the shared budget and tells the model when output was cut.
  func fit(_ text: String) -> String {
    let wanted = min(text.count, maxPerCall)
    let granted = budget.take(wanted)
    if granted >= text.count { return text }
    if granted < 200 {
      budget.refund(granted)
      return "Tool output budget for this answer is used up. Answer using the data already retrieved."
    }
    return String(text.prefix(granted)) + "\n…[truncated; narrow the query with matchText, fields or focus]"
  }

  func records(in records: [JSONValue], matchField: String?, matchText: String?) -> [JSONValue] {
    let tokens = searchTokens(matchText)
    guard !tokens.isEmpty else { return records }
    let field = matchField?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let comparison = field.isEmpty ? nil : numericComparison(matchText ?? "")
    return records.filter { record in
      if field.isEmpty { return matches(record.searchText(), tokens: tokens) }
      if let comparison {
        return record.values(at: field).contains { $0.doubleValue.map(comparison) ?? false }
      }
      let text = record.values(at: field).map { $0.searchText() }.joined(separator: " ")
      return matches(text, tokens: tokens)
    }
  }

  /// Applies matchField/matchText to a collection. `problem` explains an unknown field so the model can retry.
  func filter(
    _ found: (name: String, records: [JSONValue]),
    matchField: String?,
    matchText: String?
  ) -> (records: [JSONValue], problem: String?) {
    let requested = matchField?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    if requested.isEmpty { return (records(in: found.records, matchField: nil, matchText: matchText), nil) }
    guard let field = resolveField(requested, in: found.records) else {
      return ([], unknownField(requested, collection: found.name, records: found.records))
    }
    return (records(in: found.records, matchField: field, matchText: matchText), nil)
  }

  func fieldNames(in records: [JSONValue]) -> [String] {
    var seen = Set<String>()
    for record in records.prefix(25) {
      if case .object(let object) = record { seen.formUnion(object.keys) }
    }
    return seen.sorted()
  }

  func unknownField(_ requested: String, collection: String, records: [JSONValue]) -> String {
    "Field \"\(requested)\" not found in \(collection). Available fields: \(fieldNames(in: records).joined(separator: ", "))."
  }

  /// Resolves a requested (possibly dotted) field to a real one, tolerating case and partial names.
  func resolveField(_ requested: String, in records: [JSONValue]) -> String? {
    var resolved: [String] = []
    for segment in requested.split(separator: ".") {
      let path = resolved.joined(separator: ".")
      let samples = resolved.isEmpty ? Array(records.prefix(25)) : records.prefix(25).flatMap { $0.values(at: path) }
      var names = Set<String>()
      for sample in samples {
        if case .object(let object) = sample { names.formUnion(object.keys) }
      }
      guard let match = bestMatch(String(segment), among: names.sorted()) else { return nil }
      resolved.append(match)
    }
    return resolved.isEmpty ? nil : resolved.joined(separator: ".")
  }

  func bestMatch(_ requested: String, among names: [String]) -> String? {
    let wanted = requested.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    guard !wanted.isEmpty else { return nil }
    if let exact = names.first(where: { $0.lowercased() == wanted }) { return exact }
    let byLength: (String, String) -> Bool = { $0.count < $1.count }
    if let prefix = names.filter({ $0.lowercased().hasPrefix(wanted) }).min(by: byLength) { return prefix }
    return names.filter { $0.lowercased().contains(wanted) }.min(by: byLength)
  }

  func sorted(_ records: [JSONValue], by requested: String, descending: Bool) -> [JSONValue] {
    guard let field = resolveField(requested, in: records) else { return records }
    let keyed = records.map { record -> (record: JSONValue, number: Double?, text: String?) in
      let first = record.values(at: field).first
      return (record, first?.doubleValue, first?.scalarText?.lowercased())
    }
    return keyed.sorted { a, b in
      switch (a.number, b.number) {
      case let (x?, y?): return descending ? x > y : x < y
      case (.some, nil): return true
      case (nil, .some): return false
      default:
        switch (a.text, b.text) {
        case let (x?, y?): return descending ? x > y : x < y
        case (.some, nil): return true
        default: return false
        }
      }
    }.map { $0.record }
  }
}

func numericComparison(_ text: String) -> ((Double) -> Bool)? {
  let trimmed = text.trimmingCharacters(in: .whitespaces)
  for op in [">=", "<=", "!=", ">", "<", "="] where trimmed.hasPrefix(op) {
    guard let number = Double(trimmed.dropFirst(op.count).trimmingCharacters(in: .whitespaces)) else { return nil }
    switch op {
    case ">=": return { $0 >= number }
    case "<=": return { $0 <= number }
    case "!=": return { $0 != number }
    case ">": return { $0 > number }
    case "<": return { $0 < number }
    default: return { $0 == number }
    }
  }
  return nil
}

private let renderEncoder: JSONEncoder = {
  let encoder = JSONEncoder()
  encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
  return encoder
}()

func render(_ value: JSONValue) -> String {
  guard let data = try? renderEncoder.encode(value), let text = String(data: data, encoding: .utf8) else { return "null" }
  return text
}

/// Shrinks a value for display. Large nested collections collapse into a count unless `expand` is set;
/// `focus` keeps only nested entries that mention the given tokens.
func reduce(_ value: JSONValue, focus: [String], expand: Bool, depth: Int = 0) -> JSONValue {
  if depth > 6 { return .string("…") }
  switch value {
  case .string(let text):
    return text.count > 240 ? .string(String(text.prefix(240)) + "…") : value
  case .array(let items):
    let kept = focus.isEmpty ? items : items.filter { matches($0.searchText(includeKeys: true), tokens: focus) }
    if !expand && kept.count > 6 {
      return .string("[\(kept.count) items\(focus.isEmpty ? "" : " matching focus")]")
    }
    let shown = kept.prefix(60).map { reduce($0, focus: focus, expand: expand, depth: depth + 1) }
    return .array(kept.count > 60 ? shown + [.string("…+\(kept.count - 60) more")] : shown)
  case .object(let object):
    let kept = focus.isEmpty
      ? object
      : object.filter { matches(($0.key + " " + $0.value.searchText(includeKeys: true)).lowercased(), tokens: focus) }
    if !expand && kept.count > 12 {
      return .string("{\(kept.count) entries\(focus.isEmpty ? "" : " matching focus")}")
    }
    return .object(kept.mapValues { reduce($0, focus: focus, expand: expand, depth: depth + 1) })
  default:
    return value
  }
}

func project(_ record: JSONValue, fields: [String], focus: [String]) -> JSONValue {
  guard case .object(let object) = record else { return reduce(record, focus: focus, expand: false) }
  if fields.isEmpty {
    return .object(object.mapValues { reduce($0, focus: focus, expand: false, depth: 1) })
  }
  var picked: [String: JSONValue] = [:]
  for field in fields {
    let key = object.keys.first(where: { $0.lowercased() == field.lowercased() }) ?? field
    if let value = object[key] { picked[key] = reduce(value, focus: focus, expand: true, depth: 1) }
  }
  return .object(picked)
}

func splitList(_ text: String?) -> [String] {
  (text ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
}

// MARK: - Tools (read access to the whole eSIMS workspace)

// Schemas are built dynamically so the helper compiles without the @Generable macro plugin.
func toolSchema(name: String, description: String, properties: [(name: String, description: String, type: any Generable.Type, optional: Bool)]) -> GenerationSchema {
  let props = properties.map { property -> DynamicGenerationSchema.Property in
    let schema = property.type == Int.self
      ? DynamicGenerationSchema(type: Int.self)
      : DynamicGenerationSchema(type: String.self)
    return DynamicGenerationSchema.Property(name: property.name, description: property.description, schema: schema, isOptional: property.optional)
  }
  do {
    return try GenerationSchema(root: DynamicGenerationSchema(name: name, description: description, properties: props), dependencies: [])
  } catch {
    fatalError("Invalid tool schema for \(name): \(error)")
  }
}

func trace(_ message: @autoclosure () -> String) {
  guard ProcessInfo.processInfo.environment["ESIMS_AI_TRACE"] != nil else { return }
  FileHandle.standardError.write(Data((message() + "\n").utf8))
}

func stringArgument(_ content: GeneratedContent, _ key: String) -> String? {
  (try? content.value(String?.self, forProperty: key)) ?? nil
}

func intArgument(_ content: GeneratedContent, _ key: String) -> Int? {
  (try? content.value(Int?.self, forProperty: key)) ?? nil
}

// Reads one prepared text sheet (a class or a student) by name.
private func plainName(_ text: String) -> [String] {
  text.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
    .split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init)
}

private func sheets(in workspace: Workspace, collection: String, key: String, matching query: String) -> [(name: String, text: String)] {
  let wanted = plainName(query)
  guard !wanted.isEmpty else { return [] }
  let all = (workspace.collections[collection] ?? []).map { record in
    (name: record.values(at: key).first?.scalarText ?? "", text: record.values(at: "text").first?.scalarText ?? "")
  }
  let exact = all.filter { plainName($0.name).joined() == wanted.joined() }
  if !exact.isEmpty { return exact }
  return all.filter { sheet in
    let have = plainName(sheet.name)
    return wanted.allSatisfy { word in have.contains(word) } || have.joined().contains(wanted.joined())
  }
}

struct ReadClassTool: Tool {
  typealias Arguments = GeneratedContent

  let workspace: Workspace
  let name = "readClass"
  let description = "Reads one class section: every student with rating, status, absences and missing items."

  var parameters: GenerationSchema {
    toolSchema(name: "ReadClassArguments", description: description, properties: [
      ("section", "Section name such as BSIS 3A", String.self, false),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("readClass \(arguments.debugDescription)")
    let query = stringArgument(arguments, "section") ?? ""
    let found = sheets(in: workspace, collection: "sectionSheets", key: "sectionName", matching: query)
    if found.isEmpty {
      let names = (workspace.collections["sectionSheets"] ?? []).compactMap { $0.values(at: "sectionName").first?.scalarText }
      return "No section named \(query). Sections: \(names.joined(separator: ", "))."
    }
    return workspace.fit(found.map(\.text).joined(separator: "\n\n"))
  }
}

struct ReadStudentTool: Tool {
  typealias Arguments = GeneratedContent

  let workspace: Workspace
  let name = "readStudent"
  let description = "Reads one student's rating, attendance and every score."

  var parameters: GenerationSchema {
    toolSchema(name: "ReadStudentArguments", description: description, properties: [
      ("student", "Student name", String.self, false),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("readStudent \(arguments.debugDescription)")
    let query = stringArgument(arguments, "student") ?? ""
    let found = sheets(in: workspace, collection: "studentSheets", key: "name", matching: query)
    if found.isEmpty { return "No student named \(query)." }
    return workspace.fit(found.prefix(5).map(\.text).joined(separator: "\n"))
  }
}

struct SearchRecordsTool: Tool {
  typealias Arguments = GeneratedContent

  let workspace: Workspace
  let name = "searchRecords"
  let description = "Reads records from any eSIMS collection (students, grades, sections, courses, attendance, assessments, schedules, activity log, recycle bin, and more). Filter by text or number, sort, choose fields, and focus on one student's entries."

  var parameters: GenerationSchema {
    toolSchema(name: "SearchRecordsArguments", description: description, properties: [
      ("collection", "Collection name such as studentGrades, sectionSummaries, students, courses, attendanceRecords", String.self, false),
      ("matchField", "Optional field (dotted path like attendance.absent) to match against; omit to search every field", String.self, true),
      ("matchText", "Optional text to find, case-insensitive, all words must match. With matchField, numbers accept >, <, >=, <=, = (for example >0); omit to list records", String.self, true),
      ("sortBy", "Optional field to sort by. Ascending (smallest first) by default; prefix with - for descending, e.g. -percentage", String.self, true),
      ("fields", "Optional comma-separated fields to return in full; omit for a compact view of every field", String.self, true),
      ("focus", "Optional text, such as a student's name or id, that keeps only the records and nested entries mentioning it", String.self, true),
      ("limit", "Maximum records to return, default 15", Int.self, true),
    ])
  }

  func call(arguments: GeneratedContent) async throws -> String {
    trace("searchRecords \(arguments.debugDescription)")
    let collection = stringArgument(arguments, "collection") ?? ""
    guard let found = workspace.resolve(collection) else {
      return workspace.unknownCollection(collection)
    }
    let filtered = workspace.filter(
      found,
      matchField: stringArgument(arguments, "matchField"),
      matchText: stringArgument(arguments, "matchText")
    )
    if let problem = filtered.problem { return workspace.fit(problem) }

    var matched = filtered.records
    if var sortBy = stringArgument(arguments, "sortBy")?.trimmingCharacters(in: .whitespacesAndNewlines), !sortBy.isEmpty {
      let descending = sortBy.hasPrefix("-")
      if descending { sortBy.removeFirst() }
      matched = workspace.sorted(matched, by: sortBy, descending: descending)
    }

    let limit = max(5, min(intArgument(arguments, "limit") ?? 15, 200))
    let names = workspace.fieldNames(in: found.records)
    var unknown: [String] = []
    let fields = splitList(stringArgument(arguments, "fields")).compactMap { requested -> String? in
      let head = String(requested.split(separator: ".").first ?? "")
      if let match = workspace.bestMatch(head, among: names) { return match }
      unknown.append(requested)
      return nil
    }
    let focus = searchTokens(stringArgument(arguments, "focus"))
    if !focus.isEmpty {
      matched = matched.filter { matches($0.searchText(includeKeys: true), tokens: focus) }
    }

    var lines = ["\(found.name): \(matched.count) of \(found.records.count) records match; showing up to \(limit)."]
    if matched.isEmpty || !unknown.isEmpty {
      lines.append("Available fields: \(names.joined(separator: ", ")).")
    }
    if !unknown.isEmpty { lines.append("Unknown fields ignored: \(unknown.joined(separator: ", ")).") }
    for record in matched.prefix(limit) {
      lines.append(render(project(record, fields: fields, focus: focus)))
    }
    if matched.count > limit { lines.append("…\(matched.count - limit) more records not shown.") }
    return workspace.fit(lines.joined(separator: "\n"))
  }
}
