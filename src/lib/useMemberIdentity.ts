import { useEffect, useState } from "react";
import { User } from "firebase/auth";
import {
  EffectiveMemberIdentity,
  getEffectiveMemberIdentity,
  MEMBER_PROFILE_EVENT,
} from "./memberProfile";

export function useMemberIdentity(
  user: User | null | undefined,
  fallbackLabel = ""
): EffectiveMemberIdentity {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onUpdated = () => setVersion((v) => v + 1);
    window.addEventListener(MEMBER_PROFILE_EVENT, onUpdated);
    return () => window.removeEventListener(MEMBER_PROFILE_EVENT, onUpdated);
  }, []);

  // Reading version ensures immediate re-render after save/reset/cloud hydration
  void version;
  return getEffectiveMemberIdentity(user, fallbackLabel);
}
