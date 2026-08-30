import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { EpsHostName } from "../type";

interface DeviceStore extends EpsHostName {
    actions: {
        setEspHostname: (network: EpsHostName | null) => void;
        clearDevice: () => void;
    };
}

const defaultState = {
    hostname: "",
    service: "",
    url: "",
};

export const useEspHostnameStore = create<DeviceStore>()(
    persist(
        (set) => ({
            ...defaultState,
            actions: {
                setEspHostname: (network) => set({ ...network }),
                clearDevice: () => set(defaultState),
            },
        }),
        {
            name: "maizesense-device",
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (state) => ({
                hostname: state.hostname,
                service: state.service,
                url: state.url,
            }),
        },
    ),
);
