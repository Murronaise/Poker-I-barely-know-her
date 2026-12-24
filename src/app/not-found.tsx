import Link from "@/lib/groups/nav";
import SceneScreen, { sceneMainAction } from "@/components/SceneScreen";

export default function NotFound() {
  return (
    <SceneScreen
      picture="scene-missing"
      eyebrow="Page not found"
      title="This page has folded"
      actions={
        <Link href="/" className={sceneMainAction}>
          Back to Home
        </Link>
      }
    >
      <p>The link&apos;s wrong, or the page has gone. The rest of the app is fine.</p>
    </SceneScreen>
  );
}
