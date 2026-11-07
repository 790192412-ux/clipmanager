export default function getFileExtension(name: string) {
  const dot = name.lastIndexOf('.');
  if (dot === -1 || dot === name.length - 1) return undefined;
  return name.slice(dot + 1).toLowerCase();
}
