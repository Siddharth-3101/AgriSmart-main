package com.agrismart.ai.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.agrismart.ai.dto.AiRecommendationRequest;
import com.agrismart.ai.dto.AiRecommendationResponse;
import com.agrismart.ai.service.AiAdvisoryService;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "*")
public class AiAdvisoryController {

    private final AiAdvisoryService aiAdvisoryService;

    public AiAdvisoryController(AiAdvisoryService aiAdvisoryService) {
        this.aiAdvisoryService = aiAdvisoryService;
    }

    @PostMapping("/recommendation")
    public ResponseEntity<AiRecommendationResponse> getRecommendation(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody AiRecommendationRequest request
    ) {
        AiRecommendationResponse response = aiAdvisoryService.generateRecommendation(request, authHeader);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/integrated-advisory")
    public ResponseEntity<Map<String, Object>> getIntegratedAdvisory(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody AiRecommendationRequest request
    ) {
        Map<String, Object> response = aiAdvisoryService.generateIntegratedAdvisory(request, authHeader);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/health")
    public ResponseEntity<java.util.Map<String, Object>> healthCheck() {
        java.util.Map<String, Object> map = new java.util.HashMap<>();
        map.put("service", "AI Service (Spring Boot Gateway)");
        map.put("status", "UP");
        map.put("version", "2.0.0-multimodel");
        map.put("timestamp", System.currentTimeMillis());
        return ResponseEntity.ok(map);
    }
}