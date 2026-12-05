import { Link } from "react-router-dom";
import { useErc8004 } from "../hooks/useDiviso";
import { Badge } from "./ui";

/** Shown next to an execution signed by the keeper wallet. */
export function KeeperBadge() {
  const erc = useErc8004();
  return (
    <Link to="/agent" title="Released automatically by the Diviso Keeper">
      <Badge tone="wine">
        <img src="/diviso-keeper.svg" alt="" className="h-3.5 w-3.5" />
        Diviso Keeper{erc?.keeperAgentId !== undefined ? ` · ERC-8004 agent #${erc.keeperAgentId}` : ""}
      </Badge>
    </Link>
  );
}
