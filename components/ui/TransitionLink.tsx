"use client";

import Link from "next/link";
import { usePageTransition } from "@/components/ui/LoadingProvider";

interface TransitionLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  children: React.ReactNode;
  prefetch?: boolean;
}

export function TransitionLink({
  href,
  children,
  prefetch = true,
  onClick,
  ...props
}: TransitionLinkProps) {
  const { navigateWithTransition } = usePageTransition();
  const isExternal =
    href.startsWith("http") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:") ||
    href.startsWith("#");

  if (isExternal) {
    return (
      <a href={href} {...props} onClick={onClick}>
        {children}
      </a>
    );
  }

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      props.target === "_blank"
    ) {
      return;
    }

    e.preventDefault();
    navigateWithTransition(href);
  };

  return (
    <Link href={href} prefetch={prefetch} {...props} onClick={handleClick}>
      {children}
    </Link>
  );
}
