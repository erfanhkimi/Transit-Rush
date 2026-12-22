interface MainMenuProps {
  onStart: () => void;
}

export default function MainMenu({ onStart }: MainMenuProps) {
  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-[#0d0d1a] text-white select-none">
      {/* Title */}
      <div className="mb-2 text-center">
        <h1 className="text-6xl font-black tracking-widest text-cyan-400 drop-shadow-[0_0_20px_rgba(0,212,255,0.6)]">
          TRANSIT
        </h1>
        <h1 className="text-6xl font-black tracking-widest text-yellow-400 drop-shadow-[0_0_20px_rgba(255,215,0,0.6)] -mt-3">
          RUSH
        </h1>
      </div>

      <p className="text-gray-400 text-sm mb-10 tracking-widest uppercase">
        Every journey is a race. Every decision matters.
      </p>

      {/* How to play */}
      <div className="mb-10 max-w-sm text-center space-y-1 text-sm text-gray-400 border border-gray-700 rounded-lg px-6 py-4 bg-white/5">
        <p className="text-cyan-300 font-semibold mb-2">HOW TO PLAY</p>
        <p>🗺 Navigate the city with <span className="text-white">WASD</span> or arrow keys</p>
        <p>🚉 Press <span className="text-white">E</span> near a stop to board transport</p>
        <p>🏁 Reach your destination before time runs out</p>
        <p>⚠ Watch out for AI-generated disruptions!</p>
        <p>⚖️ Balance <span className="text-cyan-300">Time</span>, <span className="text-green-300">Money</span> and <span className="text-orange-300">Stress</span></p>
      </div>

      {/* Start button */}
      <button
        onClick={onStart}
        className="px-12 py-4 text-xl font-bold tracking-widest bg-cyan-500 hover:bg-cyan-400 text-black rounded-full transition-all duration-200 hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(0,212,255,0.4)] cursor-pointer"
      >
        START JOURNEY
      </button>

      <p className="mt-6 text-xs text-gray-600">AI-Powered Adaptive City · Built for LARPathon 2026</p>
    </div>
  );
}
