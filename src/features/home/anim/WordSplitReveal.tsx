import { motion } from 'framer-motion';
import { CALM_EASE, VIEWPORT_ONCE } from '../../../ui/motion';
import { useHomeAnim } from './homeAnimContext';

interface WordSplitRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  /** Play immediately on mount (for hero H1) rather than waiting for scroll inView */
  immediate?: boolean;
  delay?: number;
}

/**
 * Splits a heading by words and fades each word up 12px with 40ms stagger (once).
 */
export function WordSplitReveal({
  text,
  as = 'h2',
  className = '',
  immediate = false,
  delay = 0,
}: WordSplitRevealProps) {
  const { reducedMotion } = useHomeAnim();
  const words = text.split(' ').filter(Boolean);
  const Tag = as;

  if (reducedMotion) {
    return (
      <Tag className={className} style={{ textWrap: 'balance' }}>
        {text}
      </Tag>
    );
  }

  return (
    <Tag
      className={className}
      style={{ textWrap: 'balance' }}
      aria-label={text}
    >
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0"
        >
          <motion.span
            className="inline-block"
            initial={{ opacity: 0, y: 12 }}
            {...(immediate
              ? { animate: { opacity: 1, y: 0 } }
              : { whileInView: { opacity: 1, y: 0 }, viewport: VIEWPORT_ONCE })}
            transition={{
              duration: 0.38,
              delay: delay + idx * 0.04,
              ease: CALM_EASE,
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}
