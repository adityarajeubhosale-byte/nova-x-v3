
import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface OrbVisualizerProps {
  isActive: boolean;
  isSpeaking: boolean;
  isPremium?: boolean;
}

const OrbVisualizer: React.FC<OrbVisualizerProps> = ({ isActive, isSpeaking }) => {
  const [scale, setScale] = useState(1);
  
  const blobShapes = [
    "40% 60% 70% 30% / 50% 60% 40% 50%",
    "50% 50% 40% 60% / 40% 50% 60% 50%",
    "60% 40% 30% 70% / 50% 30% 70% 50%",
    "40% 60% 50% 50% / 60% 40% 50% 40%",
    "30% 70% 60% 40% / 50% 60% 30% 70%",
  ];

  useEffect(() => {
    let interval: number;
    if (isActive || isSpeaking) {
      interval = window.setInterval(() => {
        const targetScale = isSpeaking ? 1.15 + Math.random() * 0.25 : 1.05 + Math.random() * 0.1;
        setScale(targetScale);
      }, 100);
    } else {
      setScale(1);
    }
    return () => clearInterval(interval);
  }, [isActive, isSpeaking]);

  const activeColor = '#1d9bf0'; 

  return (
    <div className="relative flex items-center justify-center w-80 h-80">
      {/* Water Ripple Effect Rings */}
      <AnimatePresence>
        {(isActive || isSpeaking) && (
          <>
            {[0, 1, 2].map((i) => (
              <motion.div
                key={`ripple-${i}`}
                initial={{ scale: 0.8, opacity: 0.5 }}
                animate={{ 
                  scale: [1, 2.5], 
                  opacity: [0.6, 0],
                  borderWidth: ['2px', '0.5px']
                }}
                transition={{ 
                  duration: 2.5, 
                  repeat: Infinity, 
                  delay: i * 0.8,
                  ease: "easeOut" 
                }}
                className="absolute w-44 h-44 rounded-full border border-[#1d9bf0]"
                style={{ filter: 'blur(1px)' }}
              />
            ))}
          </>
        )}
      </AnimatePresence>

      {/* Deep Shadow Glow */}
      <motion.div
        animate={{ 
          scale: scale * 1.3,
          opacity: (isActive || isSpeaking) ? 0.45 : 0.05
        }}
        transition={{ duration: 0.5 }}
        className="absolute w-52 h-52 rounded-full blur-[70px]"
        style={{ backgroundColor: activeColor }}
      />

      {/* Core Liquid Orb */}
      <motion.div
        animate={{ 
          scale: scale,
          borderRadius: (isActive || isSpeaking) ? blobShapes : "50%",
          backgroundColor: (isActive || isSpeaking) ? activeColor : '#121417',
          rotate: (isActive || isSpeaking) ? [0, 90, 180, 270, 360] : 0,
        }}
        transition={{ 
          scale: { type: "spring", stiffness: 200, damping: 15 },
          borderRadius: { duration: 3.5, repeat: Infinity, ease: "easeInOut" },
          rotate: { duration: isSpeaking ? 10 : 20, repeat: Infinity, ease: "linear" },
          backgroundColor: { duration: 0.4 }
        }}
        className="relative w-44 h-44 flex items-center justify-center z-20 overflow-hidden border border-white/20 shadow-[0_0_60px_rgba(29,155,240,0.3)]"
        style={{ 
          boxShadow: (isActive || isSpeaking) ? `inset 0 0 50px rgba(0,0,0,0.5), 0 0 60px ${activeColor}66` : 'none'
        }}
      >
        {/* Surface Highlight */}
        {(isActive || isSpeaking) && (
          <motion.div 
            animate={{ x: [-15, 15, -15], y: [-8, 8, -8], opacity: [0.2, 0.4, 0.2] }}
            transition={{ duration: 6, repeat: Infinity }}
            className="absolute top-5 left-8 w-14 h-7 bg-white/30 blur-xl rounded-full rotate-[-30deg]"
          />
        )}

        {/* Dynamic Center Bars */}
        <div className="flex gap-2 items-center justify-center h-12 rotate-[-45deg]">
           {[...Array(6)].map((_, i) => (
             <motion.div
               key={i}
               animate={{ 
                 height: (isActive || isSpeaking) ? [12, 35, 18, 28, 14, 22][i] * scale : 5,
                 opacity: (isActive || isSpeaking) ? 0.9 : 0.1
               }}
               transition={{ repeat: Infinity, duration: 0.5 + i * 0.12, ease: "easeInOut" }}
               className="w-1.5 rounded-full bg-black/70"
             />
           ))}
        </div>
      </motion.div>
    </div>
  );
};

export default OrbVisualizer;
