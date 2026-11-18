"use client";

export function CodeProse({ text }: { text: string }) {
  if (!text) return null;
  const parts = text.split(/(`[^`\n]{1,160}`)/g);
  return (
    <>
      {parts.map((part, idx) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
          <code key={idx} className="inline-code">
            {part.slice(1, -1)}
          </code>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

export function stripInlineTicks(text: string): string {
  return text.replace(/`([^`\n]+)`/g, "$1");
}

export function countLabel(count: number, singular: string, plural?: string): string {
  const form = count === 1 ? singular : plural || `${singular}s`;
  return `${count} ${form}`;
}

