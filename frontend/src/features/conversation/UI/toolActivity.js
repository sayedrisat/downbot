/** Human-readable status for the tool the agent is running. */
export function toolActivityLabel(tool) {
  if (!tool) return 'Downbot is thinking...';
  if (tool === 'searchDocuments') return 'Searching your documents...';
  if (tool === 'getUserContext') return 'Checking what I remember about you...';
  if (tool === 'setUserContext') return 'Saving this to memory...';
  if (/search|tavily|extract|crawl/i.test(tool)) return 'Searching the web...';
  return 'Using a tool...';
}
