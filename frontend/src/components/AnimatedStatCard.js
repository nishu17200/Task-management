import React from 'react';
import { motion } from 'framer-motion';

const AnimatedStatCard = ({
  icon: Icon,
  title,
  value,
  change,
  isPositive = true,
  bgColor = 'blue',
  delay = 0,
}) => {
  const colorMap = {
    blue: { border: 'border-blue-500', bg: 'bg-blue-50', text: 'text-blue-700' },
    green: { border: 'border-green-500', bg: 'bg-green-50', text: 'text-green-700' },
    orange: { border: 'border-orange-500', bg: 'bg-orange-50', text: 'text-orange-700' },
    purple: { border: 'border-purple-500', bg: 'bg-purple-50', text: 'text-purple-700' },
  };

  const colors = colorMap[bgColor] || colorMap.blue;

  const cardVariants = {
    hidden: { opacity: 0, x: -30 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.5,
        delay: delay * 0.1,
        ease: 'easeOut',
      },
    },
  };

  const numberVariants = {
    hidden: { opacity: 0, scale: 0.5 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.6,
        delay: delay * 0.1 + 0.2,
        ease: 'easeOut',
      },
    },
  };

  return (
    <motion.div
      className={`stat-card ${colors.border} relative overflow-hidden group`}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      whileHover={{ y: -8, boxShadow: '0 20px 40px rgba(37, 99, 235, 0.2)' }}
      transition={{ duration: 0.3 }}
    >
      {/* Gradient background animation */}
      <motion.div
        className={`absolute inset-0 ${colors.bg} opacity-0 -z-10`}
        whileHover={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
      />

      {/* Icon container */}
      <motion.div
        className={`w-12 h-12 rounded-lg ${colors.bg} flex items-center justify-center mb-4`}
        whileHover={{ scale: 1.1, rotate: 5 }}
        transition={{ duration: 0.2 }}
      >
        {Icon && <Icon className={`w-6 h-6 ${colors.text}`} />}
      </motion.div>

      {/* Content */}
      <div className="relative z-10">
        <p className="text-gray-600 text-sm font-medium mb-2">{title}</p>

        <motion.div
          className="text-3xl font-bold text-gray-900 mb-2"
          variants={numberVariants}
          initial="hidden"
          animate="visible"
        >
          {value}
        </motion.div>

        {change && (
          <motion.p
            className={`text-sm font-semibold ${isPositive ? 'text-green-600' : 'text-red-600'}`}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: delay * 0.1 + 0.3, duration: 0.4 }}
          >
            {isPositive ? '↑' : '↓'} {change}% from last month
          </motion.p>
        )}
      </div>

      {/* Animated border gradient on hover */}
      <motion.div
        className="absolute inset-0 border-l-4 border-t-4 border-transparent rounded-lg pointer-events-none"
        whileHover={{
          borderLeftColor: '#2563eb',
          borderTopColor: '#2563eb',
        }}
        transition={{ duration: 0.3 }}
      />
    </motion.div>
  );
};

export default AnimatedStatCard;
