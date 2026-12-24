package com.agrismart.ai.service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import com.agrismart.ai.dto.AiRecommendationRequest;
import com.agrismart.ai.dto.AiRecommendationResponse;
import com.agrismart.ai.dto.CropData;
import com.agrismart.ai.dto.FarmData;
import com.agrismart.ai.dto.SoilHealthData;
import com.agrismart.ai.dto.WeatherData;

@Service
public class AiAdvisoryService {

    private final AiDataService aiDataService;
    private final RestTemplate restTemplate;

    @Value("${python.ai.url:http://localhost:5000}")
    private String pythonAiUrl;

    public AiAdvisoryService(AiDataService aiDataService, RestTemplate restTemplate) {
        this.aiDataService = aiDataService;
        this.restTemplate = restTemplate;
    }

    public AiRecommendationResponse generateRecommendation(AiRecommendationRequest request, String token) {
        // 1. Fetch Real Data with Fallbacks
        FarmData farm = request.getFarmId() != null ? aiDataService.getFarm(request.getFarmId(), token) : null;
        CropData crop = request.getCropId() != null ? aiDataService.getCrop(request.getCropId(), token) : null;
        WeatherData weather = request.getFarmId() != null ? aiDataService.getWeather(request.getFarmId(), token) : null;
        SoilHealthData soilHealth = aiDataService.getSoilHealth(token);

        // Extract or default values
        String soilType = farm != null && farm.getSoilType() != null ? farm.getSoilType() : "Loamy Soil";
        String waterSource = farm != null && farm.getWaterSource() != null ? farm.getWaterSource() : "Borewell";
        Double area = farm != null && farm.getArea() != null ? farm.getArea() : 1.0;
        String location = farm != null && farm.getLocation() != null ? farm.getLocation() : "";

        String cropName = crop != null && crop.getCropName() != null ? crop.getCropName() : (request.getCropName() != null ? request.getCropName() : "Rice");
        String status = crop != null && crop.getStatus() != null ? crop.getStatus() : "Vegetative";
        String season = crop != null && crop.getSeason() != null ? crop.getSeason() : "Kharif";

        Double temp = weather != null && weather.getTemperature() != null ? weather.getTemperature() : 28.0;
        Double humidity = weather != null && weather.getHumidity() != null ? weather.getHumidity() : 70.0;
        Double rainfall = weather != null && weather.getRainfall() != null ? weather.getRainfall() : 150.0;
        Double windSpeed = weather != null && weather.getWindSpeed() != null ? weather.getWindSpeed() : 4.0;

        Double n = soilHealth != null && soilHealth.getNitrogen() != null ? soilHealth.getNitrogen() : 60.0;
        Double p = soilHealth != null && soilHealth.getPhosphorus() != null ? soilHealth.getPhosphorus() : 40.0;
        Double k = soilHealth != null && soilHealth.getPotassium() != null ? soilHealth.getPotassium() : 50.0;
        Double ph = soilHealth != null && soilHealth.getPh() != null ? soilHealth.getPh() : 6.5;

        // 2. Build Python AI Request Payload
        Map<String, Object> aiRequest = new HashMap<>();
        aiRequest.put("soil_type", soilType);
        aiRequest.put("soil_ph", ph);
        aiRequest.put("soil_moisture", 35.0);
        aiRequest.put("organic_carbon", 1.0);
        aiRequest.put("electrical_conductivity", 1.0);

        aiRequest.put("nitrogen_level", n);
        aiRequest.put("phosphorus_level", p);
        aiRequest.put("potassium_level", k);

        aiRequest.put("temperature", temp);
        aiRequest.put("humidity", humidity);
        aiRequest.put("rainfall", rainfall);
        aiRequest.put("wind_speed_kmh", windSpeed);
        aiRequest.put("sunlight_hours", 8.0);

        aiRequest.put("crop_type", cropName);
        aiRequest.put("growth_stage", status);
        aiRequest.put("season", season);

        aiRequest.put("irrigation_type", "Rainfed");
        aiRequest.put("previous_crop", "Wheat");
        aiRequest.put("water_source", waterSource);
        aiRequest.put("field_area_hectare", area);
        aiRequest.put("region", "South");
        aiRequest.put("mulching_used", "No");
        aiRequest.put("previous_irrigation_mm", 0.0);
        aiRequest.put("location", location);

        // Also build integrated farm context payload
        Map<String, Object> integratedRequest = new HashMap<>();
        integratedRequest.put("nitrogen", n);
        integratedRequest.put("phosphorus", p);
        integratedRequest.put("potassium", k);
        integratedRequest.put("ph", ph);
        integratedRequest.put("soilType", soilType);
        integratedRequest.put("temperature", temp);
        integratedRequest.put("humidity", humidity);
        integratedRequest.put("rainfall", rainfall);
        integratedRequest.put("season", season);
        integratedRequest.put("waterAvailability", waterSource);
        integratedRequest.put("waterSource", waterSource);
        integratedRequest.put("location", location);
        integratedRequest.put("fieldArea", area);
        integratedRequest.put("selectedCrop", cropName);

        // 3. Call Python Multimodel AI Service
        String fertilizer = "NPK 120:60:60 (Standard Balanced Dosage)";
        String irrigation = "Drip Irrigation (Every 3 Days)";
        String cropAdvice = "AI advisory generated for " + cropName + " using your real farm, soil health, and weather conditions.";
        
        AiRecommendationResponse response = new AiRecommendationResponse(fertilizer, irrigation, cropAdvice);

        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(aiRequest, headers);

            @SuppressWarnings("unchecked")
            Map<String, Object> aiResponse = restTemplate.postForObject(
                    pythonAiUrl + "/api/ai/recommend",
                    entity,
                    Map.class
            );

            if (aiResponse != null && Boolean.TRUE.equals(aiResponse.get("success"))) {
                if (aiResponse.get("fertilizerRecommendation") != null) {
                    response.setFertilizer(aiResponse.get("fertilizerRecommendation").toString());
                }
                if (aiResponse.get("irrigationRecommendation") != null) {
                    response.setIrrigation(aiResponse.get("irrigationRecommendation").toString());
                }
                if (aiResponse.get("dosage") != null) {
                    response.setDosage(aiResponse.get("dosage").toString());
                }
                if (aiResponse.get("waterConservationTip") != null) {
                    response.setWaterConservationTip(aiResponse.get("waterConservationTip").toString());
                }
                if (aiResponse.get("splitSchedule") instanceof List) {
                    response.setSplitSchedule((List<String>) aiResponse.get("splitSchedule"));
                }
                if (aiResponse.get("soilAmendments") instanceof List) {
                    response.setSoilAmendments((List<String>) aiResponse.get("soilAmendments"));
                }
                if (aiResponse.get("recommendedIrrigationMethods") instanceof List) {
                    response.setRecommendedIrrigationMethods((List<String>) aiResponse.get("recommendedIrrigationMethods"));
                }
                if (aiResponse.get("cropProfile") instanceof Map) {
                    response.setCropProfile((Map<String, Object>) aiResponse.get("cropProfile"));
                }
            }

            // Also try fetching integrated advisory
            try {
                HttpEntity<Map<String, Object>> intEntity = new HttpEntity<>(integratedRequest, headers);
                @SuppressWarnings("unchecked")
                Map<String, Object> fullAdvisory = restTemplate.postForObject(
                        pythonAiUrl + "/api/ai/integrated-advisory",
                        intEntity,
                        Map.class
                );
                if (fullAdvisory != null && Boolean.TRUE.equals(fullAdvisory.get("success"))) {
                    response.setFullIntegratedAdvisory(fullAdvisory);
                }
            } catch (Exception ex) {
                // Secondary integrated call optional
            }

        } catch (Exception e) {
            System.err.println("AiAdvisoryService: Python AI endpoint fallback: " + e.getMessage());
        }

        return response;
    }

    public Map<String, Object> generateIntegratedAdvisory(AiRecommendationRequest request, String token) {
        FarmData farm = request.getFarmId() != null ? aiDataService.getFarm(request.getFarmId(), token) : null;
        CropData crop = request.getCropId() != null ? aiDataService.getCrop(request.getCropId(), token) : null;
        WeatherData weather = request.getFarmId() != null ? aiDataService.getWeather(request.getFarmId(), token) : null;
        SoilHealthData soilHealth = aiDataService.getSoilHealth(token);

        Map<String, Object> req = new HashMap<>();
        req.put("nitrogen", soilHealth != null && soilHealth.getNitrogen() != null ? soilHealth.getNitrogen() : 60.0);
        req.put("phosphorus", soilHealth != null && soilHealth.getPhosphorus() != null ? soilHealth.getPhosphorus() : 40.0);
        req.put("potassium", soilHealth != null && soilHealth.getPotassium() != null ? soilHealth.getPotassium() : 50.0);
        req.put("ph", soilHealth != null && soilHealth.getPh() != null ? soilHealth.getPh() : 6.5);
        req.put("soilType", farm != null && farm.getSoilType() != null ? farm.getSoilType() : "Loamy Soil");
        req.put("temperature", weather != null && weather.getTemperature() != null ? weather.getTemperature() : 28.0);
        req.put("humidity", weather != null && weather.getHumidity() != null ? weather.getHumidity() : 70.0);
        req.put("rainfall", weather != null && weather.getRainfall() != null ? weather.getRainfall() : 150.0);
        req.put("season", crop != null && crop.getSeason() != null ? crop.getSeason() : "Monsoon");
        req.put("waterAvailability", farm != null && farm.getWaterSource() != null ? farm.getWaterSource() : "Medium");
        req.put("waterSource", farm != null && farm.getWaterSource() != null ? farm.getWaterSource() : "Borewell");
        req.put("location", farm != null && farm.getLocation() != null ? farm.getLocation() : "");
        req.put("fieldArea", farm != null && farm.getArea() != null ? farm.getArea() : 1.0);
        if (crop != null && crop.getCropName() != null) {
            req.put("selectedCrop", crop.getCropName());
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(req, headers);

        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> result = restTemplate.postForObject(
                    pythonAiUrl + "/api/ai/integrated-advisory",
                    entity,
                    Map.class
            );
            return result != null ? result : new HashMap<>();
        } catch (Exception e) {
            Map<String, Object> errorMap = new HashMap<>();
            errorMap.put("success", false);
            errorMap.put("error", e.getMessage());
            return errorMap;
        }
    }
}