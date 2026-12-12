import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface OrganizationContextType {
    activeOrganizationId: number | null;
    setActiveOrganizationId: (id: number | null) => void;
    clearOrganizationState: () => void;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

const parseStoredOrgId = (raw: string | null): number | null => {
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

export const OrganizationProvider = ({ children }: { children: ReactNode }) => {
    const [activeOrganizationId, setActiveOrganizationIdState] = useState<number | null>(() => {
        const stored = localStorage.getItem('activeOrganizationId');
        const parsed = parseStoredOrgId(stored);
        if (stored && parsed === null) {
            localStorage.removeItem('activeOrganizationId');
        }
        return parsed;
    });

    // Write localStorage synchronously so api.ts reads the updated X-Organization-Id
    // before subsequent navigate() calls mount destination queries.
    const setActiveOrganizationId = useCallback((id: number | null) => {
        const normalized = id !== null && Number.isInteger(id) && id > 0 ? id : null;
        if (normalized !== null) {
            localStorage.setItem('activeOrganizationId', normalized.toString());
        } else {
            localStorage.removeItem('activeOrganizationId');
        }
        setActiveOrganizationIdState(normalized);
    }, []);

    const clearOrganizationState = useCallback(() => {
        localStorage.removeItem('activeOrganizationId');
        setActiveOrganizationIdState(null);
    }, []);

    return (
        <OrganizationContext.Provider value={{ activeOrganizationId, setActiveOrganizationId, clearOrganizationState }}>
            {children}
        </OrganizationContext.Provider>
    );
};

export const useOrganizationState = () => {
    const context = useContext(OrganizationContext);
    if (context === undefined) {
        throw new Error('useOrganizationState must be used within an OrganizationProvider');
    }
    return context;
};
