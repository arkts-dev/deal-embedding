package dev.deal.embedding.capabilities;
import dev.deal.embedding.capabilities.ICapabilityResult;
interface ICapabilityService {
    String describe();
    // The provider owner's live consent for its own modules: granted, denied or withdrawn.
    String consent();
    void invoke(String requestId, String functionName, String argumentsJson, ICapabilityResult callback);
    void cancel(String requestId);
}
