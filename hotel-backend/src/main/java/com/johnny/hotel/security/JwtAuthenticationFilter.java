package com.johnny.hotel.security;

import com.johnny.hotel.util.JwtUtil;
import com.johnny.hotel.mapper.SysRoleMapper;
import com.johnny.hotel.mapper.SysUserMapper;
import com.johnny.hotel.entity.SysRole;
import com.johnny.hotel.enums.UserStatus;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtUtil jwtUtil;
    private final SysUserMapper users;
    private final SysRoleMapper roles;
    private final JwtRevocationService revocationService;

    @Autowired
    public JwtAuthenticationFilter(JwtUtil jwtUtil, SysUserMapper users, SysRoleMapper roles,
                                   JwtRevocationService revocationService) {
        this.jwtUtil = jwtUtil;
        this.users = users;
        this.roles = roles;
        this.revocationService = revocationService;
    }

    public JwtAuthenticationFilter(JwtUtil jwtUtil, SysUserMapper users, SysRoleMapper roles) {
        this(jwtUtil, users, roles, null);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String authorizationHeader = request.getHeader("Authorization");
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }
        String token = authorizationHeader.substring(7);

        try {
            if (revocationService != null && revocationService.isRevoked(token)) {
                throw new IllegalArgumentException("Token has been revoked");
            }
            Claims claims = jwtUtil.parseToken(token);
            Long userId = Long.valueOf(claims.getSubject());
            var user = users.selectById(userId);
            if (user == null || !Integer.valueOf(UserStatus.ACTIVE.getCode()).equals(user.getStatus())) {
                throw new IllegalArgumentException("Account is not active");
            }

            List<String> issuedRoles = jwtUtil.getRolesFromToken(token);
            List<String> currentRoles = roles.selectRolesByUserId(userId).stream()
                    .map(SysRole::getRoleCode)
                    .toList();
            List<String> effectiveRoles = issuedRoles.stream()
                    .filter(currentRoles::contains)
                    .distinct()
                    .toList();
            AuthenticationSurface surface = jwtUtil.getSurface(claims);
            if (surface == null || effectiveRoles.isEmpty()) {
                throw new IllegalArgumentException("Token has no current authority");
            }
            if (surface == AuthenticationSurface.CUSTOMER_PUBLIC
                    && !(effectiveRoles.size() == 1 && effectiveRoles.contains("CUSTOMER"))) {
                throw new IllegalArgumentException("Customer surface is no longer valid");
            }
            if (surface == AuthenticationSurface.PMS_INTERNAL
                    && effectiveRoles.size() == 1 && effectiveRoles.contains("CUSTOMER")) {
                throw new IllegalArgumentException("Internal surface is no longer valid");
            }

            List<SimpleGrantedAuthority> authorities = new java.util.ArrayList<>(effectiveRoles.stream()
                    .map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                    .toList());
            authorities.add(new SimpleGrantedAuthority("SURFACE_" + surface.name()));

            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(
                            user.getEmail(),
                            null,
                            authorities
                    );

            authentication.setDetails(userId);

            SecurityContextHolder.getContext().setAuthentication(authentication);

        } catch (Exception e) {
            SecurityContextHolder.clearContext();
        }

        filterChain.doFilter(request, response);
    }
}
