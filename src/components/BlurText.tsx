"use client";

import { motion } from "framer-motion";

interface BlurTextProps {
  text: string;
  className?: string;
}

/**
 * Restrained React Bits-style blur-to-crisp reveal for headings.
 * Respects reduced motion via the parent <MotionConfig reducedMotion="user">.
 */
export function BlurText({ text, className }: BlurTextProps) {
  return (
    <motion.h1
      initial={{ opacity: 0, filter: "blur(6px)", y: 8 }}
      animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {text}
    </motion.h1>
  );
}
