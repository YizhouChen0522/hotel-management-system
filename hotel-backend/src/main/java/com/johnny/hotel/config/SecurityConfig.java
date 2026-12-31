package com.johnny.hotel.config;

import com.johnny.hotel.common.Result;
import com.johnny.hotel.security.JwtAuthenticationFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import tools.jackson.databind.ObjectMapper;
import org.springframework.web.cors.*;
import java.util.List;
import java.util.Set;

@Configuration
@EnableMethodSecurity
@EnableConfigurationProperties(SecuritySurfaceProperties.class)
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ObjectMapper objectMapper;
    private final SecuritySurfaceProperties surfaceProperties;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          ObjectMapper objectMapper,SecuritySurfaceProperties surfaceProperties) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.objectMapper = objectMapper;
        this.surfaceProperties=surfaceProperties;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors->cors.configurationSource(corsConfigurationSource()))

                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )

                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/api/auth/login",
                                "/api/auth/logout",
                                "/api/auth/register/customer",
                                "/api/internal/auth/login",
                                "/api/internal/auth/logout",
                                "/api/public/auth/customer/login",
                                "/api/public/auth/customer/logout",
                                "/api/public/auth/customer/register",
                                "/api/public/catalog/**",
                                "/api/public/site/**",
                                "/api/public/time-context",
                                "/api/health",
                                "/api/health/ready",
                                "/api/auth/register/employee",
                                "/api/payments/webhooks/**",
                                "/api/payments/refund-webhooks/MOCK"
                        ).permitAll()
                        .requestMatchers("/api/public/customer/**").access((authentication,context)->new AuthorizationDecision(authentication.get().getAuthorities().stream().anyMatch(a->"SURFACE_CUSTOMER_PUBLIC".equals(a.getAuthority()))&&authentication.get().getAuthorities().stream().anyMatch(a->"ROLE_CUSTOMER".equals(a.getAuthority()))))
                        .requestMatchers("/api/public/**").denyAll()
                        // Enforce role checks at HTTP filter layer before @Valid DTO validation on sensitive write routes
                        .requestMatchers(HttpMethod.POST, "/api/admin/room-types", "/api/admin/room-types/*/disable", "/api/admin/room-types/*/enable").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/admin/room-types/*").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/admin/room-types/*/rates/*").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.DELETE, "/api/admin/room-types/*/rates/*").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/admin/night-audit/execute").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/cashier/drawers").access(internalRoles("ROLE_FINANCE", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/finance/ar/**").access(internalRoles("ROLE_FINANCE", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/payroll/policy").access(internalRoles("ROLE_HR_ADMIN", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/payroll/compensations", "/api/payroll/periods", "/api/payroll/payslips/*/adjustments").access(internalRoles("ROLE_HR_ADMIN", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/payroll/payslips/*/pay").access(internalRoles("ROLE_FINANCE", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/admin/reservation-policies", "/api/admin/reservation-policies/*/validate", "/api/admin/reservation-policies/*/activate", "/api/admin/reservation-policies/active/disable").access(internalRoles("ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/admin/reservation-policies/*").access(internalRoles("ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/admin/cms/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/admin/cms/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.DELETE, "/api/admin/cms/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.POST, "/api/staff/spatial/bindings/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.PUT, "/api/staff/spatial/bindings/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .requestMatchers(HttpMethod.DELETE, "/api/staff/spatial/bindings/**").access(internalRoles("ROLE_MANAGER", "ROLE_OWNER", "ROLE_SUPER_ADMIN"))
                        .anyRequest().hasAuthority("SURFACE_PMS_INTERNAL")
                )

                .exceptionHandling(exception -> exception
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(401);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.setCharacterEncoding("UTF-8");

                            Result<Void> result = Result.error(401, "Unauthorized", "AUTH_UNAUTHORIZED");
                            response.getWriter().write(objectMapper.writeValueAsString(result));
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(403);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.setCharacterEncoding("UTF-8");

                            Result<Void> result = Result.error(403, "Forbidden", "AUTH_FORBIDDEN");
                            response.getWriter().write(objectMapper.writeValueAsString(result));
                        })
                )

                .addFilterBefore(
                        jwtAuthenticationFilter,
                        UsernamePasswordAuthenticationFilter.class
                );

        return http.build();
    }

    @Bean CorsConfigurationSource corsConfigurationSource(){var source=new UrlBasedCorsConfigurationSource();source.registerCorsConfiguration("/api/public/**",cors(surfaceProperties.getPublicSurface().getAllowedOrigins()));source.registerCorsConfiguration("/api/**",cors(surfaceProperties.getInternal().getAllowedOrigins()));return source;}
    private CorsConfiguration cors(List<String> origins){var c=new CorsConfiguration();c.setAllowedOrigins(origins==null?List.of():origins.stream().filter(s->s!=null&&!s.isBlank()).toList());c.setAllowedMethods(List.of("GET","POST","PUT","DELETE","OPTIONS"));c.setAllowedHeaders(List.of("Authorization","Content-Type","Idempotency-Key"));c.setAllowCredentials(true);c.setMaxAge(3600L);return c;}

    private AuthorizationManager<RequestAuthorizationContext> internalRoles(String... roles) {
        Set<String> allowed = Set.of(roles);
        return (authenticationSupplier, context) -> {
            var auth = authenticationSupplier.get();
            if (auth == null || !auth.isAuthenticated()) {
                return new AuthorizationDecision(false);
            }
            boolean hasSurface = false;
            boolean hasRole = false;
            for (var authority : auth.getAuthorities()) {
                String name = authority.getAuthority();
                if ("SURFACE_PMS_INTERNAL".equals(name)) {
                    hasSurface = true;
                } else if (allowed.contains(name)) {
                    hasRole = true;
                }
            }
            return new AuthorizationDecision(hasSurface && hasRole);
        };
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
