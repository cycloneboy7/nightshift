import { useEffect, useRef } from "react";
import { ArenaEndlessEngine } from "./game/engine";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(()=>{
    const canvas = canvasRef.current;
    if(!canvas) return;

    const engine = new ArenaEndlessEngine(canvas);
    engine.start();
    return () => engine.destroy();
  }, []);

  return (
    <main className="w-screen h-[100dvh] flex items-center justify-center bg-[#0B1020] text-[#EEF2FF] overflow-hidden">
      <div className="relative w-full h-full overflow-hidden bg-[#0E1528]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block pixel-canvas cursor-crosshair touch-none"
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
    </main>
  );
}
