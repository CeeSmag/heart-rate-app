// Quality as filled bars plus a word, never by colour alone (T7.6).
interface Props {
  /** 0 = nothing yet, 1 = weak, 2 = fair, 3 = good. */
  level: 0 | 1 | 2 | 3;
  label: string;
}

export function SignalLevel({ level, label }: Props) {
  return (
    <p class="level" data-level={level}>
      <svg viewBox="0 0 22 16" width="22" height="16" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <rect
            key={n}
            x={(n - 1) * 8}
            y={16 - n * 5 - 1}
            width="6"
            height={n * 5 + 1}
            rx="2"
            class={n <= level ? 'on' : ''}
          />
        ))}
      </svg>
      {label}
    </p>
  );
}
