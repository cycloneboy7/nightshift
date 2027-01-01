import { useEffect, useRef } from "react";
import { ArenaEndlessEngine } from "./game/engine";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ArenaEndlessEngine | null>(null);

  useEffect(()=>{
    const canvas = canvasRef.current;
    if(!canvas) return;

    const engine = new ArenaEndlessEngine(canvas);
    engineRef.current = engine;
    engine.start();
    
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      engine.handleKeyDown(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.handleKeyUp(e.code);
    }

    const onBlur = () => engine.handleBlur();

    window.addEventListener('keydown', onKeyDown, {passive: false});
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);


    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      engine.destroy();
      engineRef.current = null;
    }
  }, []);

  const updatePointerCoords = (clinetX: number, clinetY: number) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;

    if(!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    if(rect.width  <= 0 || rect.height <= 0) return;

    const nx = Math.max(0, Math.min(1, (clinetX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clinetY - rect.top) / rect.height));
    engine.handlePointerMove(nx, ny);
  }

  return (
    <main className="w-screen h-[100dvh] flex items-center justify-center bg-[#0B1020] text-[#EEF2FF] overflow-hidden">
      <div className="relative w-full h-full overflow-hidden bg-[#0E1528]">
        <canvas
          ref={canvasRef}
          className="w-full h-full block pixel-canvas cursor-crosshair touch-none"
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={(e) => {
            if (e.pointerType !== 'touch') {
              updatePointerCoords(e.clientX, e.clientY);
            }
          }}

          onPointerDown={(e) => {
            if (e.pointerType !== 'touch') {
              updatePointerCoords(e.clientX, e.clientY);
              engineRef.current?.handlePointerDown(e.button);
            }
          }}

          onPointerUp={(e) => {
            if (e.pointerType !== 'touch') {
              engineRef.current?.handlePointerUp(e.button);
            }
          }}   
        />
      </div>
    </main>
  );
}
