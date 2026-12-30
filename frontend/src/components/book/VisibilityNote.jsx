export const VisibilityNote = ({ className = "" }) => (
  <div
    className={`text-xs font-soft text-zinc-500 dark:text-zinc-400 ${className}`}
  >
    <p lang="ja">本棚・星・感想は、プロフィールなどで誰でも見られます</p>
    <p lang="en">
      Your bookshelf, ratings and reviews are visible to anyone, on your profile
      and elsewhere.
    </p>
  </div>
);
