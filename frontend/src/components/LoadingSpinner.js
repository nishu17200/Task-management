import React from 'react';
import { motion } from 'framer-motion';

const LoadingSpinner = ({ size = 'md', fullPage = false, message = 'Loading...' }) => {
  const sizeMap = {
    sm: 32,
    md: 48,
    lg: 64,
  };

  const size_px = sizeMap[size] || sizeMap.md;

  const spinnerVariants = {
    animate: {
      rotate: 360,
      transition: {
        duration: 1.5,
        repeat: Infinity,
        ease: 'linear',
      },
    },
  };

  const pulseVariants = {
    animate: {
      scale: [1, 1.1, 1],
      opacity: [1, 0.7, 1],
      transition: {
        duration: 2,
        repeat: Infinity,
        ease: 'easeInOut',
      },
    },
  };

  const containerVariants = {
    animate: {
      opacity: [0, 1],
      transition: {
        duration: 0.3,
      },
    },
  };

  const spinner = (
    <motion.div
      className="flex flex-col items-center justify-center gap-4"
      variants={containerVariants}
      animate="animate"
    >
      <div className="relative" style={{ width: size_px, height: size_px }}>
        {/* Outer rotating ring */}
        <motion.svg
          className="absolute inset-0"
          width={size_px}
          height={size_px}
          viewBox="0 0 50 50"
          variants={spinnerVariants}
          animate="animate"
        >
          <circle
            cx="25"
            cy="25"
            r="20"
            fill="none"
            stroke="url(#gradient)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="62.83 125.66"
          />
          <defs>
            <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: '#2563eb', stopOpacity: 1 }} />
              <stop offset="50%" style={{ stopColor: '#7c3aed', stopOpacity: 1 }} />
              <stop offset="100%" style={{ stopColor: '#06b6d4', stopOpacity: 1 }} />
            </linearGradient>
          </defs>
        </motion.svg>

        {/* Center pulsing dot */}
        <motion.div
          className="absolute inset-0 flex items-center justify-center"
          variants={pulseVariants}
          animate="animate"
        >
          <div
            className="rounded-full bg-gradient-to-r from-blue-500 to-indigo-600"
            style={{ width: size_px / 3, height: size_px / 3 }}
          />
        </motion.div>
      </div>

      {message && (
        <motion.p
          className="text-gray-600 font-medium text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {message}
        </motion.p>
      )}
    </motion.div>
  );

  if (fullPage) {
    return (
      <motion.div
        className="fixed inset-0 flex items-center justify-center bg-white/80 backdrop-blur-sm z-50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {spinner}
      </motion.div>
    );
  }

  return spinner;
};

export default LoadingSpinner;
