import { permanentRedirect } from "next/navigation";

/** The examples page was removed; old links land on the home page. */
export default function ExamplesPage() {
  permanentRedirect("/");
}
