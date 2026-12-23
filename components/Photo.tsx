import Image, { type ImageProps } from "next/image";

/** A recipe or dish picture. Family photos are private and already small, so they come straight from
 *  storage and never pass through (or stay in) the site's shared image cache. */
export function Photo(props: ImageProps) {
  return <Image {...props} alt={props.alt} unoptimized={typeof props.src === "string"} />;
}
