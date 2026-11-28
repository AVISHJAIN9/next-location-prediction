import React, { useEffect } from 'react';
import { useSpring, useTransform, motion } from 'framer-motion';

export const AnimatedNumber = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) => {
  const numericValue = typeof value === 'number' ? value : parseFloat(value) || 0;

  const spring = useSpring(numericValue, {
    mass: 0.6,
    stiffness: 90,
    damping: 18,
  });

  const display = useTransform(spring, (current) => {
    return `${prefix}${current.toFixed(decimals)}${suffix}`;
  });

  useEffect(() => {
    spring.set(numericValue);
  }, [numericValue, spring]);

  return <motion.span className={`tabular-data inline-block ${className}`}>{display}</motion.span>;
};

export default AnimatedNumber;
