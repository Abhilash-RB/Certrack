import { Link } from "react-router-dom";

export function Brand() {
  return (
    <Link className="brand" aria-label="CerTrack home" to="/">
      CerTrack<sup className="text-xs">®</sup>
    </Link>
  );
}
