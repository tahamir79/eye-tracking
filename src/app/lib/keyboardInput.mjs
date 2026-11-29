export function keyText(value, shifted = false) {
  return shifted ? value.toUpperCase() : value.toLowerCase();
}

export function insertSuggestion(text, suggestion, shifted = false) {
  const word = suggestion.toLowerCase();
  const rendered = shifted ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  const prefix = text.match(/[a-z]+$/i)?.[0];
  if (prefix && word.startsWith(prefix.toLowerCase())) {
    return text.slice(0, -prefix.length) + rendered + " ";
  }
  const separator = text && !/\s$/.test(text) ? " " : "";
  return text + separator + rendered + " ";
}
