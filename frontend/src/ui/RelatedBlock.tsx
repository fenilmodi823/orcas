import './RelatedBlock.css';

export interface RelatedItem {
  readonly id: string;
  readonly name: string;
}

export interface RelatedBlockProps {
  readonly items: readonly RelatedItem[];
  readonly onSelect: (id: string) => void;
}

/**
 * S6c2 Related block: a planet or moon lists spacecraft with stretches centred
 * on it, and a spacecraft lists the bodies it has stretches around. Choosing a
 * chip selects that body and flies there.
 */
export function RelatedBlock({ items, onSelect }: RelatedBlockProps) {
  if (items.length === 0) return null;

  return (
    <section className="related-block" aria-label="Related">
      <h3 className="related-block__title">Related</h3>
      <div className="related-block__list">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className="related-block__chip"
            onClick={() => onSelect(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
    </section>
  );
}
