import { notFound } from "next/navigation";

/** Every unknown address under a language ends up here and shows the site's own 404 page. */
export default function CatchAllPage() {
  notFound();
}
