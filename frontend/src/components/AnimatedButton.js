import React, { useState } from 'react';
import { motion } from 'framer-motion';

const AnimatedButton = ({
  children,
  onClick,
  disabled = false,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}) => {
  const [isPressed, setIsPressed] = useState(false);

  const variantStyles = {
    primary: 'bg-gradient-to-r from-blue-500 to-indigo-600',
    secondary: 'bg-white border border-gray-200 text-blue-600',
    danger: 'bg-red-500 hover:bg-red-600',
    success: 'bg-green-500 hover:bg-green-600',
  };

  const sizeStyles = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <motion.button
      className={`
        btn
        ${variantStyles[variant] || variantStyles.primary}
        ${sizeStyles[size] || sizeStyles.md}
        ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}
        ${className}
        text-white font-semibold rounded-lg
        transition-all duration-200
        shadow-sm hover:shadow-md
        relative overflow-hidden
      `}
      whileHover={!disabled ? { scale: 1.02, y: -2 } : {}}
      whileTap={!disabled ? { scale: 0.98, y: 0 } : {}}
      onClick={onClick}
      disabled={disabled}
      onMouseDown={() => !disabled && setIsPressed(true)}
      onMouseUp={() => setIsPressed(false)}
      onMouseLeave={() => setIsPressed(false)}
      {...props}
    >
      <motion.div
        className="absolute inset-0 bg-white opacity-0"
        initial={{ opacity: 0, scale: 0 }}
        animate={isPressed ? { opacity: 0.2, scale: 2 } : { opacity: 0, scale: 0 }}
        transition={{ duration: 0.6 }}
        style={{ borderRadius: '50%' }}
      />
      <span className="relative z-10">{children}</span>
    </motion.button>
  );
};

export default AnimatedButton;
