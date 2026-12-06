let counter = 0

export function newId(prefix = 'n'): string {
  counter += 1
  return `${prefix}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function resetIdCounter(): void {
  counter = 0
}
