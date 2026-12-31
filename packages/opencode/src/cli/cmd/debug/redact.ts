// Redact only the rendered output; the resolved configuration must remain usable by providers.
const secretName = /(?:api.?key|secret|password|token$|authorization$|cookie$|credential|private.?key)/i

const secretOption = /(?:^|[-_])(?:key|token|secret|password)$/i

function redactCommand(command: unknown[]): unknown[] {
  let hideNext = false
  return command.map((arg) => {
    const hide = hideNext
    hideNext = false
    if (hide || typeof arg !== "string") return redactConfig(arg, hide)
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=")
      const name = equals === -1 ? arg : arg.slice(0, equals)
      if (secretOption.test(name) || secretName.test(name)) {
        if (equals !== -1) return name + "=***"
        hideNext = true
        return name
      }
    }
    return redactConfig(arg)
  })
}

export function redactConfig(value: unknown, sensitive = false): unknown {
  if (typeof value === "string") {
    if (sensitive) return "***"
    if (/^https?:\/\//i.test(value)) {
      if (!URL.canParse(value)) return "***"
      const url = new URL(value)
      if (url.username || url.password || [...url.searchParams.keys()].some((name) => secretName.test(name))) return "***"
    }
    return value
  }
  if (Array.isArray(value)) return value.map((item) => redactConfig(item, sensitive))
  if (value === null || typeof value !== "object") return value

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      const name = key.toLowerCase()
      const hide = sensitive || name === "headers" || name === "environment" || secretName.test(key)
      return [key, !hide && name === "command" && Array.isArray(item) ? redactCommand(item) : redactConfig(item, hide)]
    }),
  )
}
