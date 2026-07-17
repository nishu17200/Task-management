import React from 'react';
import { motion } from 'framer-motion';

const AnimatedCard = ({ children, delay = 0, hover = true, className = '', ...props }) => {
  const variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        delay: delay * 0.1,
        ease: 'easeOut',
      },
    },
  };

  const hoverVariants = hover
    ? {
        whileHover: { y: -8, boxShadow: '0 20px 40px rgba(37, 99, 235, 0.15)' },
        transition: { duration: 0.2 },
      }
    : {};

  return (
    <motion.div
      className={`card ${className}`}
      variants={variants}
      initial="hidden"
      animate="visible"
      {...hoverVariants}
      {...props}
    >
      {children}
    </motion.div>
  );
};

export default AnimatedCard;
