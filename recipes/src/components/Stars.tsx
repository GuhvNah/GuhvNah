interface Props {
  value: number;
  onChange?: (v: number) => void;
  size?: "sm" | "lg";
}

export function Stars({ value, onChange, size = "sm" }: Props) {
  return (
    <span className={`stars stars-${size}`} aria-label={value ? `${value} of 5 stars` : "Not rated"}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            className={n <= value ? "on" : ""}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            // Tapping the current rating clears it.
            onClick={(e) => {
              e.stopPropagation();
              onChange(n === value ? 0 : n);
            }}
          >
            ★
          </button>
        ) : (
          <span key={n} className={n <= value ? "on" : ""}>
            ★
          </span>
        ),
      )}
    </span>
  );
}

export function Heart({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`heart ${on ? "on" : ""}`}
      aria-pressed={on}
      aria-label={on ? "Remove from favourites" : "Add to favourites"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      {on ? "♥" : "♡"}
    </button>
  );
}
