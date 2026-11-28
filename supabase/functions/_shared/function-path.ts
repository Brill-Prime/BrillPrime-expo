export function getFunctionPathSegments(request: Request, functionName: string): string[] {
  const segments = new URL(request.url).pathname.split('/').filter(Boolean);
  const functionIndex = segments.indexOf(functionName);
  return functionIndex >= 0 ? segments.slice(functionIndex + 1) : segments;
}
