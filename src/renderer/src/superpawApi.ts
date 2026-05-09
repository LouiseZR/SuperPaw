type SuperPawWindow = Window & { superpaw?: Window["superpaw"] };

export function superpawApi(): Window["superpaw"] | undefined {
  return (window as SuperPawWindow).superpaw;
}
