"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { CircleX, FileText, Upload, X } from "lucide-react";
import { cn } from "cn";
import { hintClass, labelClass } from "@/components/field-styles";
import { describeAcceptedTypes, formatFileSize, matchesAccept } from "./file-utils";

export interface DropzoneInputProps {
  id: string;
  name: string;
  label: string;
  accept: string;
  hint: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function DropzoneInput({
  id,
  name,
  label,
  accept,
  hint,
  required,
  disabled,
  className,
}: DropzoneInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  const hintId = useId();
  const errorId = useId();
  const acceptedSummary = describeAcceptedTypes(accept);

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;

    const handleReset = () => {
      setSelectedFile(null);
      setDropError(null);
      setIsDragging(false);
      dragDepthRef.current = 0;
    };

    form.addEventListener("reset", handleReset);
    return () => form.removeEventListener("reset", handleReset);
  }, []);

  function isControlDisabled(): boolean {
    const input = inputRef.current;
    if (disabled) return true;
    if (!input) return false;
    return input.disabled || input.matches(":disabled");
  }

  function rejectFile(message: string) {
    const input = inputRef.current;
    if (input) input.value = "";
    setSelectedFile(null);
    setDropError(message);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.item(0) ?? null;
    if (file && !matchesAccept(file, accept)) {
      rejectFile(`Unsupported file type. Choose ${acceptedSummary}.`);
      return;
    }

    setDropError(null);
    setSelectedFile(file);
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (isControlDisabled()) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (isControlDisabled()) {
      event.dataTransfer.dropEffect = "none";
      return;
    }
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);

    if (isControlDisabled()) return;

    const file = event.dataTransfer.files.item(0);
    const input = inputRef.current;
    if (!file || !input) return;

    if (!matchesAccept(file, accept)) {
      rejectFile(`Unsupported file type. Choose ${acceptedSummary}.`);
      return;
    }

    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
    } catch {
      rejectFile("Drop could not attach this file in your browser. Click to browse instead.");
      return;
    }

    setDropError(null);
    setSelectedFile(file);
  }

  function handleReplace() {
    if (isControlDisabled()) return;
    inputRef.current?.click();
  }

  function handleClear() {
    if (isControlDisabled()) return;
    const input = inputRef.current;
    if (input) {
      input.value = "";
      input.focus();
    }
    setSelectedFile(null);
    setDropError(null);
  }

  const describedBy = dropError ? `${hintId} ${errorId}` : hintId;

  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={id} className={`${labelClass} block`}>
        {label}
      </label>

      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-dragging={isDragging ? "true" : undefined}
        data-has-file={selectedFile ? "true" : undefined}
        className={cn(
          "relative rounded-control border bg-sheet transition-[border-color,background-color] duration-[160ms] ease-[var(--ease-out)]",
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-stamp",
          isDragging
            ? "border-dashed border-stamp bg-stamp-tint"
            : dropError
              ? "border-dashed border-violation bg-violation-tint/50"
              : selectedFile
                ? "border-solid border-line bg-sheet"
                : "border-dashed border-line hover:border-ink-muted/70 hover:bg-surface-subtle/50",
        )}
      >
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="file"
          accept={accept}
          required={required}
          disabled={disabled}
          tabIndex={selectedFile ? -1 : undefined}
          aria-invalid={dropError ? true : undefined}
          aria-describedby={describedBy}
          onChange={handleInputChange}
          className={cn(
            "absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 outline-none disabled:cursor-not-allowed",
            selectedFile && "pointer-events-none",
          )}
        />

        {selectedFile ? (
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-stamp">
                <FileText aria-hidden className="size-5" />
              </span>
              <div className="min-w-0">
                <p title={selectedFile.name} className="truncate font-sans text-sm font-semibold text-ink">
                  {selectedFile.name}
                </p>
                <p className="tabular font-sans text-sm text-ink-muted">
                  {formatFileSize(selectedFile.size)} · Drop a new file to replace
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleReplace}
                disabled={disabled}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-line bg-sheet px-3.5 font-sans text-sm font-semibold text-ink transition-[border-color,background-color] duration-[160ms] ease-[var(--ease-out)] hover:border-ink-muted/60 hover:bg-surface-subtle disabled:pointer-events-none disabled:opacity-50"
              >
                Change file
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={disabled}
                aria-label={`Remove ${selectedFile.name}`}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control border border-transparent text-ink-muted transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface-subtle hover:text-ink disabled:pointer-events-none disabled:opacity-50"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-6 text-center sm:flex-row sm:justify-start sm:gap-3.5 sm:text-left">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-control transition-[color,background-color] duration-[160ms] ease-[var(--ease-out)]",
                isDragging ? "bg-stamp text-sheet" : "bg-surface-subtle text-stamp",
              )}
            >
              <Upload aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-sans text-sm font-semibold text-ink">
                {isDragging ? "Drop file to attach" : "Drop file here, or click to browse"}
              </p>
              <p className="font-sans text-sm text-ink-muted">Accepts {acceptedSummary}</p>
            </div>
          </div>
        )}
      </div>

      <p id={hintId} className={hintClass}>
        {hint}
      </p>

      {dropError && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-2 rounded-control border border-violation/25 bg-violation-tint px-3 py-2 font-sans text-sm text-violation"
        >
          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{dropError}</span>
        </p>
      )}
    </div>
  );
}
