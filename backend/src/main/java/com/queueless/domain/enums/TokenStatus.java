package com.queueless.domain.enums;

public enum TokenStatus {
    WAITING,
    CALLED,
    SERVING,
    SERVED,
    SKIPPED,
    CANCELLED;

    public boolean isActive() {
        return this == WAITING || this == CALLED || this == SERVING;
    }

    public boolean isTerminal() {
        return this == SERVED || this == SKIPPED || this == CANCELLED;
    }
}
