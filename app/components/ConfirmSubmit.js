"use client";
// Илгээхийн өмнө баталгаажуулах асуулт гаргадаг submit товч
export default function ConfirmSubmit({ message, className, children, ...rest }) {
  return (
    <button type="submit" className={className} onClick={(e) => { if (!window.confirm(message)) e.preventDefault(); }} {...rest}>
      {children}
    </button>
  );
}
