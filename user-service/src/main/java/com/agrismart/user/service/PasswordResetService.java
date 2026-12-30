package com.agrismart.user.service;

import com.agrismart.user.entity.User;
import com.agrismart.user.exception.BadRequestException;
import com.agrismart.user.repository.UserRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.io.UnsupportedEncodingException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PasswordResetService {

    private static final long CODE_TTL_SECONDS = 600; // 10 minutes
    private static final int MAX_ATTEMPTS = 5;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JavaMailSender mailSender;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, ResetEntry> resetStore = new ConcurrentHashMap<>();

    @Value("${spring.mail.username:}")
    private String mailFrom;

    public PasswordResetService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JavaMailSender mailSender
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailSender = mailSender;
    }

    private record ResetEntry(String code, Instant expiresAt, int attempts) {}

    public void sendResetCode(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        if (mailFrom == null || mailFrom.isBlank()) {
            throw new BadRequestException("Email service (Google SMTP) is not configured yet. Please set SPRING_MAIL_USERNAME and SPRING_MAIL_PASSWORD on the backend.");
        }

        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            // Do not reveal whether an email exists
            return;
        }

        String code = String.format("%06d", secureRandom.nextInt(1_000_000));
        resetStore.put(email, new ResetEntry(code, Instant.now().plusSeconds(CODE_TTL_SECONDS), 0));

        String recipientName = userOpt.get().getName();
        if (recipientName == null || recipientName.isBlank()) {
            recipientName = "Farmer";
        }

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, true, "UTF-8");
            helper.setFrom(mailFrom, "AgriSmart");
            helper.setTo(email);
            helper.setSubject("Your AgriSmart Password Reset Code: " + code);

            String plainText = buildPlainTextTemplate(recipientName, code);
            String htmlBody = buildHtmlTemplate(recipientName, code);
            helper.setText(plainText, htmlBody);

            mailSender.send(mimeMessage);
        } catch (MessagingException | UnsupportedEncodingException e) {
            resetStore.remove(email);
            throw new BadRequestException("Failed to send verification email. Please check Google SMTP credentials and try again.");
        }
    }

    private String buildPlainTextTemplate(String name, String code) {
        return "Hello " + name + ",\n\n"
                + "We received a request to reset your AgriSmart account password.\n"
                + "Your 6-digit verification code is:\n\n"
                + "    " + code + "\n\n"
                + "This code expires in 10 minutes and can be used once.\n"
                + "If you did not request a password reset, you can safely ignore this email.\n\n"
                + "— AgriSmart Team";
    }

    private String buildHtmlTemplate(String name, String code) {
        String safeName = escapeHtml(name);
        return "<!DOCTYPE html>"
                + "<html lang=\"en\">"
                + "<head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1.0\"></head>"
                + "<body style=\"margin:0;padding:0;background-color:#f0f7f1;font-family:'Segoe UI',Arial,Helvetica,sans-serif;\">"
                + "  <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background-color:#f0f7f1;padding:32px 16px;\">"
                + "    <tr>"
                + "      <td align=\"center\">"
                + "        <table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:520px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(21,128,61,0.10);\">"
                + "          <tr>"
                + "            <td style=\"background:linear-gradient(135deg,#15803d,#16a34a);padding:28px 32px;text-align:center;\">"
                + "              <div style=\"font-size:26px;font-weight:700;color:#ffffff;letter-spacing:0.3px;\">&#127793; AgriSmart</div>"
                + "              <div style=\"font-size:13px;color:#dcfce7;margin-top:4px;\">Smart Farming Intelligence Platform</div>"
                + "            </td>"
                + "          </tr>"
                + "          <tr>"
                + "            <td style=\"padding:32px 32px 24px 32px;color:#1f2937;\">"
                + "              <h2 style=\"margin:0 0 12px 0;font-size:20px;color:#14532d;\">Reset Your Password</h2>"
                + "              <p style=\"margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;\">Hello <strong>" + safeName + "</strong>,</p>"
                + "              <p style=\"margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#374151;\">We received a request to reset your AgriSmart account password. Enter the verification code below to continue:</p>"
                + "              <div style=\"background-color:#f0fdf4;border:2px dashed #16a34a;border-radius:12px;padding:18px;text-align:center;margin:0 0 24px 0;\">"
                + "                <span style=\"font-size:34px;font-weight:800;letter-spacing:10px;color:#15803d;font-family:'Courier New',monospace;\">" + code + "</span>"
                + "              </div>"
                + "              <p style=\"margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#6b7280;\">&#9201; This code expires in <strong>10 minutes</strong> and allows up to 5 verification attempts.</p>"
                + "              <p style=\"margin:0;font-size:13px;line-height:1.5;color:#6b7280;\">If you did not request a password reset, you can safely ignore this email — your account remains secure.</p>"
                + "            </td>"
                + "          </tr>"
                + "          <tr>"
                + "            <td style=\"background-color:#f9fafb;padding:16px 32px;text-align:center;border-top:1px solid #e5e7eb;\">"
                + "              <p style=\"margin:0;font-size:12px;color:#9ca3af;\">&copy; AgriSmart &bull; Automated security message. Please do not reply.</p>"
                + "            </td>"
                + "          </tr>"
                + "        </table>"
                + "      </td>"
                + "    </tr>"
                + "  </table>"
                + "</body>"
                + "</html>";
    }

    private String escapeHtml(String input) {
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    public void resetPassword(String rawEmail, String rawCode, String newPassword) {
        String email = normalizeEmail(rawEmail);
        String code = rawCode == null ? "" : rawCode.trim();

        if (code.isEmpty()) {
            throw new BadRequestException("Verification code is required.");
        }
        if (newPassword == null || newPassword.length() < 6) {
            throw new BadRequestException("New password must be at least 6 characters.");
        }

        ResetEntry entry = resetStore.get(email);
        if (entry == null) {
            throw new BadRequestException("No active reset code found for this email. Please request a new code.");
        }

        if (Instant.now().isAfter(entry.expiresAt())) {
            resetStore.remove(email);
            throw new BadRequestException("Verification code has expired. Please request a new code.");
        }

        if (entry.attempts() >= MAX_ATTEMPTS) {
            resetStore.remove(email);
            throw new BadRequestException("Too many invalid attempts. Please request a new verification code.");
        }

        if (!entry.code().equals(code)) {
            resetStore.put(email, new ResetEntry(entry.code(), entry.expiresAt(), entry.attempts() + 1));
            throw new BadRequestException("Invalid verification code.");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new BadRequestException("Account not found."));

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        resetStore.remove(email);
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new BadRequestException("Email address is required.");
        }
        return email.trim().toLowerCase();
    }
}
