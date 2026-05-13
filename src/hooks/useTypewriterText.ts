import { useEffect, useState } from "react";

/** Reveal `full` progressively (ChatGPT-style) after it is known in full. */
export function useTypewriterText(full: string, active: boolean, msPerChar = 14) {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!active) {
      setOut("");
      return;
    }
    if (!full) {
      setOut("");
      return;
    }
    setOut("");
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setOut(full.slice(0, i));
      if (i >= full.length) clearInterval(id);
    }, msPerChar);
    return () => clearInterval(id);
  }, [full, active, msPerChar]);
  return out;
}
