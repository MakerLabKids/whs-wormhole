// A module worker that runs a show's MicroPython code (MicroPython's own WebAssembly port, MIT licence,
// docs/mpy/micropython.mjs + .wasm, from the npm package @micropython/micropython-webassembly-pyscript).
// The page sends {code}; the code becomes /myshow.py next to /showkit.py, render.py draws every frame of
// every show in it, and this sends back {ok, info: [{title, frames, fps, hold}], bin: Uint8Array, printed}
// or {ok: false, error, printed}. The page stops a run that takes too long by ending the worker.
import { loadMicroPython } from "./micropython.mjs";

let mp = null, render = "", printed = [];
const here = new URL(".", import.meta.url);

async function boot() {
  mp = await loadMicroPython({ heapsize: 4 * 1024 * 1024,
    stdout: (l) => printed.push(l), stderr: (l) => printed.push(l) });
  const get = (p) => fetch(new URL(p, here)).then((r) => { if (!r.ok) throw new Error("could not load " + p); return r.text(); });
  const [kit, ren] = await Promise.all([get("../shows/teams/showkit.py"), get("render.py")]);
  mp.FS.writeFile("/showkit.py", kit);
  render = ren;
}

self.onmessage = async (e) => {
  printed = [];
  try {
    if (!mp) await boot();
    mp.FS.writeFile("/myshow.py", e.data.code);
    mp.runPython(render);
    const bin = mp.FS.readFile("/out.bin").slice();
    const info = JSON.parse(new TextDecoder().decode(mp.FS.readFile("/out.json")));
    self.postMessage({ ok: true, info, bin, printed }, [bin.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, error: String((err && err.message) || err), printed });
  }
};
