import { Empty } from "../components/ui";

export function NotFound() {
  return <Empty title="This page doesn't exist" action={{ to: "/", label: "Go home" }} />;
}
