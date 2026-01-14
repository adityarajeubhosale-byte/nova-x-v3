
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

interface VoiceVisualizerProps {
  isActive: boolean;
  isSpeaking: boolean;
  volume?: number; // Real-time volume 0-1
}

const VoiceVisualizer: React.FC<VoiceVisualizerProps> = ({ isActive, isSpeaking, volume = 0 }) => {
  const [bars, setBars] = useState<number[]>(Array(24).fill(4));

  useEffect(() => {
    if (isActive || isSpeaking) {
      // Use the real volume to calculate bar heights
      // Add a bit of noise for texture
      const newBars = bars.map(() => {
        const base = volume * 40;
        const noise = Math.random() * 5;
        return Math.max(4, base + noise);
      });
      setBars(newBars);
    } else {
      setBars(Array(24).fill(4));
    }
  }, [volume, isActive, isSpeaking]);

  const activeColor = '#1d9bf0';

  return (
    <div className="flex items-center justify-center gap-[3px] h-12 px-4 overflow-hidden">
      {bars.map((height, i) => (
        <motion.div
          key={i}
          animate={{ height: `${height}px` }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          style={{ 
            backgroundColor: isSpeaking ? activeColor : (isActive ? `${activeColor}99` : '#2f3336'),
            boxShadow: isSpeaking && volume > 0.1 ? `0 0 12px ${activeColor}` : 'none'
          }}
          className="w-[3px] rounded-full transition-all duration-150"
        />
      ))}
    </div>
  );
};

export default VoiceVisualizer;
