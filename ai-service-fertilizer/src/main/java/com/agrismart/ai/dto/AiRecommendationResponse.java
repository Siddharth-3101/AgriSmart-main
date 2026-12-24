package com.agrismart.ai.dto;

import java.util.List;
import java.util.Map;

public class AiRecommendationResponse {

    private String fertilizer;
    private String irrigation;
    private String crop;
    
    // Extended Multimodel Fields
    private String dosage;
    private List<String> splitSchedule;
    private List<String> soilAmendments;
    private List<String> recommendedIrrigationMethods;
    private String waterConservationTip;
    private Map<String, Object> cropProfile;
    private Map<String, Object> fullIntegratedAdvisory;

    public AiRecommendationResponse() {
    }

    public AiRecommendationResponse(
            String fertilizer,
            String irrigation,
            String crop) {

        this.fertilizer = fertilizer;
        this.irrigation = irrigation;
        this.crop = crop;
    }

    public String getFertilizer() {
        return fertilizer;
    }

    public void setFertilizer(String fertilizer) {
        this.fertilizer = fertilizer;
    }

    public String getIrrigation() {
        return irrigation;
    }

    public void setIrrigation(String irrigation) {
        this.irrigation = irrigation;
    }

    public String getCrop() {
        return crop;
    }

    public void setCrop(String crop) {
        this.crop = crop;
    }

    public String getDosage() {
        return dosage;
    }

    public void setDosage(String dosage) {
        this.dosage = dosage;
    }

    public List<String> getSplitSchedule() {
        return splitSchedule;
    }

    public void setSplitSchedule(List<String> splitSchedule) {
        this.splitSchedule = splitSchedule;
    }

    public List<String> getSoilAmendments() {
        return soilAmendments;
    }

    public void setSoilAmendments(List<String> soilAmendments) {
        this.soilAmendments = soilAmendments;
    }

    public List<String> getRecommendedIrrigationMethods() {
        return recommendedIrrigationMethods;
    }

    public void setRecommendedIrrigationMethods(List<String> recommendedIrrigationMethods) {
        this.recommendedIrrigationMethods = recommendedIrrigationMethods;
    }

    public String getWaterConservationTip() {
        return waterConservationTip;
    }

    public void setWaterConservationTip(String waterConservationTip) {
        this.waterConservationTip = waterConservationTip;
    }

    public Map<String, Object> getCropProfile() {
        return cropProfile;
    }

    public void setCropProfile(Map<String, Object> cropProfile) {
        this.cropProfile = cropProfile;
    }

    public Map<String, Object> getFullIntegratedAdvisory() {
        return fullIntegratedAdvisory;
    }

    public void setFullIntegratedAdvisory(Map<String, Object> fullIntegratedAdvisory) {
        this.fullIntegratedAdvisory = fullIntegratedAdvisory;
    }
}