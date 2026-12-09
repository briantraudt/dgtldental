import { useLayoutEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { minRowsFor, nearLimit } from "../../server/field-limits.ts";
import { cn } from "@/lib/utils";

function Count({ length, maxLength }: { length: number; maxLength: number }) {
  if (!nearLimit(length, maxLength)) return null;
  return <p className="text-right text-xs text-muted-foreground">{length} / {maxLength}</p>;
}

function fitTextarea(node: HTMLTextAreaElement, rows: number) {
  const styles = window.getComputedStyle(node);
  const line = Number.parseFloat(styles.lineHeight) || 20;
  const pad = (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  const border = (Number.parseFloat(styles.borderTopWidth) || 0) + (Number.parseFloat(styles.borderBottomWidth) || 0);
  const min = rows * line + pad + border;
  node.style.height = "auto";
  node.style.height = `${Math.max(node.scrollHeight, min)}px`;
}

export function CountedInput({
  maxLength,
  value,
  onChange,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { maxLength: number }) {
  const text = String(value ?? "");
  return (
    <div className="w-full min-w-0">
      <Input
        {...props}
        value={value}
        maxLength={text.length > maxLength ? undefined : maxLength}
        className={cn("w-full", className)}
        onChange={(event) => {
          const next = event.target.value;
          if (next.length > maxLength && next.length > text.length) {
            event.target.value = text.length > maxLength ? next.slice(0, text.length) : next.slice(0, maxLength);
          }
          onChange?.(event);
        }}
      />
      <Count length={text.length} maxLength={maxLength} />
    </div>
  );
}

export function AutoGrowTextarea({
  maxLength,
  value,
  onChange,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { maxLength: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = String(value ?? "");
  const rows = minRowsFor(maxLength);
  const lengthRef = useRef(text.length);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    lengthRef.current = value == null ? node.value.length : text.length;
    const fit = () => fitTextarea(node, rows);
    fit();
    const parent = node.parentElement;
    let width = parent?.clientWidth ?? 0;
    const observer = new ResizeObserver(() => {
      const nextWidth = parent?.clientWidth ?? 0;
      if (nextWidth === width) return;
      width = nextWidth;
      fit();
    });
    if (parent) observer.observe(parent);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [text, rows, value]);

  return (
    <div className="w-full min-w-0">
      <textarea
        {...props}
        ref={ref}
        rows={rows}
        value={value}
        maxLength={text.length > maxLength ? undefined : maxLength}
        onChange={(event) => {
          const next = event.target.value;
          if (next.length > maxLength && next.length > lengthRef.current) {
            event.target.value = lengthRef.current > maxLength ? next.slice(0, lengthRef.current) : next.slice(0, maxLength);
          }
          lengthRef.current = event.target.value.length;
          fitTextarea(event.currentTarget, rows);
          onChange?.(event);
        }}
        style={{ overflow: "hidden", resize: "none", ...props.style }}
        className={cn(
          "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      />
      <Count length={text.length} maxLength={maxLength} />
    </div>
  );
}
