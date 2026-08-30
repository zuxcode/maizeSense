import { getEpsHostName } from "@/lib/api";
import { useEspHostnameStore } from "@/lib/stores/use-esp-hostname-store";
import { useCallback } from "react";

export function useEspHostName() {
    const setEspHostname = useEspHostnameStore(
        (state) => state.actions.setEspHostname,
    );

    const loadEspHostname = useCallback(async () => {
        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 3000);

        try {
            const response = await getEpsHostName(controller.signal);

            setEspHostname(response);
        } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") {
                console.log({
                    text1: "ESP hostname request timed out",
                    type: "error",
                });
            } else {
                console.log({
                    text1: "Failed to get ESP hostname",
                    type: "error",
                });
                __DEV__ && console.warn("Failed to get ESP hostname", error);
            }
        } finally {
            clearTimeout(timeout);
        }
    }, [setEspHostname]);

    return { loadEspHostname };
}
