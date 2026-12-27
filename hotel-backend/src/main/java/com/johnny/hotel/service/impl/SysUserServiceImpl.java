package com.johnny.hotel.service.impl;

import com.johnny.hotel.dto.RegisterCustomerRequest;
import com.johnny.hotel.dto.LoginRequest;
import com.johnny.hotel.dto.RegisterEmployeeRequest;
import com.johnny.hotel.entity.SysRole;
import com.johnny.hotel.entity.SysUser;
import com.johnny.hotel.entity.SysAuditLog;
import com.johnny.hotel.enums.UserStatus;
import com.johnny.hotel.mapper.SysRoleMapper;
import com.johnny.hotel.mapper.SysUserMapper;
import com.johnny.hotel.mapper.SysUserRoleMapper;
import com.johnny.hotel.mapper.SysAuditLogMapper;
import com.johnny.hotel.service.SysUserService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.johnny.hotel.vo.UserVO;
import com.johnny.hotel.vo.LoginVO;
import com.johnny.hotel.vo.PendingUserVO;
import com.johnny.hotel.util.JwtUtil;
import com.johnny.hotel.exception.BusinessException;

import java.util.List;

@Service
public class SysUserServiceImpl implements SysUserService {

    private final SysUserMapper sysUserMapper;
    private final SysRoleMapper sysRoleMapper;
    private final SysUserRoleMapper sysUserRoleMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final SysAuditLogMapper sysAuditLogMapper;
    private final com.johnny.hotel.wallet.WalletOpeningService walletOpening;
    private final com.johnny.hotel.organization.OrganizationMapper organization;
    private final com.johnny.hotel.pricing.DynamicPricingBootstrapService pricingBootstrap;
    private final com.johnny.hotel.pagination.PaginationSupport pagination;

    public SysUserServiceImpl(SysUserMapper sysUserMapper,
                              SysRoleMapper sysRoleMapper,
                              SysUserRoleMapper sysUserRoleMapper,
                              PasswordEncoder passwordEncoder,
                              JwtUtil JwtUtil,
                              SysAuditLogMapper sysAuditLogMapper,
                              com.johnny.hotel.wallet.WalletOpeningService walletOpening,
                              com.johnny.hotel.organization.OrganizationMapper organization,
                              com.johnny.hotel.pricing.DynamicPricingBootstrapService pricingBootstrap,
                              com.johnny.hotel.pagination.PaginationSupport pagination) {
        this.sysUserMapper = sysUserMapper;
        this.sysRoleMapper = sysRoleMapper;
        this.sysUserRoleMapper = sysUserRoleMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = JwtUtil;
        this.sysAuditLogMapper = sysAuditLogMapper;
        this.walletOpening = walletOpening;
        this.organization = organization;
        this.pricingBootstrap = pricingBootstrap;
        this.pagination = pagination;
    }

    @Override
    public SysUser getUserById(Long id) {
        return sysUserMapper.selectById(id);
    }
    @Override
    public UserVO visibleUserById(Long id, Long actorId) {
        var actor = sysUserMapper.selectById(actorId);
        if (actor == null || !Integer.valueOf(1).equals(actor.getStatus())) {
            throw new org.springframework.security.access.AccessDeniedException("User access denied");
        }
        var roles = actorId.equals(id) ? java.util.Set.<String>of() : sysRoleMapper.selectRolesByUserId(actorId).stream()
                .map(SysRole::getRoleCode).collect(java.util.stream.Collectors.toSet());
        if (!actorId.equals(id) && roles.stream().noneMatch(java.util.Set.of("STAFF", "MANAGER", "OWNER", "SUPER_ADMIN")::contains))
            throw new BusinessException(404, "User not found");
        var user = sysUserMapper.selectById(id);
        if (user == null) throw new BusinessException(404, "User not found");
        if (!actorId.equals(id) && !roles.contains("SUPER_ADMIN")
                && sysRoleMapper.selectRolesByUserId(id).stream().noneMatch(role -> "CUSTOMER".equals(role.getRoleCode())))
            throw new BusinessException(404, "User not found");
        return UserVO.builder().id(user.getId()).username(user.getUsername())
                .realName(user.getRealName()).phone(user.getPhone()).email(user.getEmail())
                .status(user.getStatus()).build();
    }
    @Override
    public UserVO getUserByEmail(String email) {
        SysUser user = sysUserMapper.selectByEmail(email);
        if (user == null) {
            throw new BusinessException("User not found");
        }
        return UserVO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .realName(user.getRealName())
                .phone(user.getPhone())
                .email(user.getEmail())
                .status(user.getStatus())
                .build();
    }
    @Override
    @Transactional
    public UserVO registerCustomer(RegisterCustomerRequest request) {
        SysUser existingUser = sysUserMapper.selectByUsername(request.getUsername());

        if (existingUser != null) {
            throw BusinessException.coded("AUTH_USERNAME_EXISTS", "Username already exists");
        }

        SysUser existingEmailUser = sysUserMapper.selectByEmail(request.getEmail());

        if (existingEmailUser != null) {
            throw BusinessException.coded("AUTH_EMAIL_EXISTS", "Email already exists");
        }

        SysRole customerRole = sysRoleMapper.selectByRoleCode("CUSTOMER");

        if (customerRole == null) {
            throw new BusinessException("CUSTOMER role does not exist");
        }

        String encodedPassword = passwordEncoder.encode(request.getPassword());

        SysUser user = SysUser.builder()
                .username(request.getUsername())
                .password(encodedPassword)
                .realName(request.getRealName())
                .phone(request.getPhone())
                .email(request.getEmail())
                .status(UserStatus.ACTIVE.getCode())
                .build();

        com.johnny.hotel.service.support.BillingRules.one(sysUserMapper.insert(user));
        walletOpening.openForNewUser(user.getId());

        sysUserRoleMapper.insertUserRole(user.getId(), customerRole.getId());

        return UserVO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .realName(user.getRealName())
                .phone(user.getPhone())
                .email(user.getEmail())
                .status(user.getStatus())
                .build();
    }
    @Override
    public LoginVO login(LoginRequest request) {
        return loginInternal(request);
    }
    @Override public LoginVO loginCustomer(LoginRequest request){return authenticate(request,true);}
    @Override public LoginVO loginInternal(LoginRequest request){return authenticate(request,false);}
    private LoginVO authenticate(LoginRequest request,boolean customerSurface) {
        SysUser user = sysUserMapper.selectByEmail(request.getEmail());

        if (user == null) {
            throw BusinessException.coded("AUTH_INVALID_CREDENTIALS", "User doesn't exist");
        }
        if ("system_night_audit".equals(user.getUsername())) {
            throw BusinessException.coded("AUTH_SYSTEM_ACCOUNT_BLOCKED", "System accounts cannot sign in");
        }
        if (user.getStatus() == null || user.getStatus() != UserStatus.ACTIVE.getCode()) {
            throw BusinessException.coded("AUTH_ACCOUNT_INACTIVE", "Account is not active");
        }
        boolean passwordMatches = passwordEncoder.matches(
                request.getPassword(),
                user.getPassword()
        );

        if (!passwordMatches) {
            throw BusinessException.coded("AUTH_INVALID_CREDENTIALS", "Invalid email or password");
        }
        List<SysRole> roleList = sysRoleMapper.selectRolesByUserId(user.getId());

        List<String> roles = roleList.stream()
                .map(SysRole::getRoleCode)
                .toList();
        boolean customer=roles.size()==1&&roles.contains("CUSTOMER");
        if(customerSurface&&!customer)throw BusinessException.coded("AUTH_CUSTOMER_ACCOUNT_REQUIRED","Customer account required");
        if(!customerSurface&&customer)throw BusinessException.coded("AUTH_INTERNAL_ACCOUNT_REQUIRED","Internal employee account required");

        UserVO userVO = UserVO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .realName(user.getRealName())
                .phone(user.getPhone())
                .email(user.getEmail())
                .status(user.getStatus())
                .build();

        String token = jwtUtil.generateToken(
                user.getId(),
                user.getEmail(),
                user.getUsername(),
                roles,customerSurface?com.johnny.hotel.security.AuthenticationSurface.CUSTOMER_PUBLIC:com.johnny.hotel.security.AuthenticationSurface.PMS_INTERNAL
        );
        return LoginVO.builder()
                .token(token)
                .user(userVO)
                .roles(roles)
                .build();
    }
    @Override
    @Transactional
    public UserVO registerEmployee(RegisterEmployeeRequest request) {
        if (sysUserMapper.selectByUsername(request.getUsername() )!= null) {
            throw BusinessException.coded("AUTH_USERNAME_EXISTS", "Username already exists");
        }
        if (sysUserMapper.selectByEmail(request.getEmail()) != null) {
            throw BusinessException.coded("AUTH_EMAIL_EXISTS", "Email already exists");
        }
        SysRole role = sysRoleMapper.selectByRoleCode(request.getApplyRoleCode());

        if (role == null) {
            throw new BusinessException("Applied role does not exist");
        }

        if ("CUSTOMER".equals(request.getApplyRoleCode()) || "SUPER_ADMIN".equals(request.getApplyRoleCode())) {
            throw new BusinessException("This role cannot be applied through employee registration");
        }

        SysUser user = SysUser.builder()
                .username(request.getUsername())
                .password(passwordEncoder.encode(request.getPassword()))
                .realName(request.getRealName())
                .phone(request.getPhone())
                .email(request.getEmail())
                .status(UserStatus.PENDING.getCode())
                .applyRoleCode(request.getApplyRoleCode())
                .applyReason(request.getApplyReason())
                .build();

        com.johnny.hotel.service.support.BillingRules.one(sysUserMapper.insert(user));
        walletOpening.openForNewUser(user.getId());

        return UserVO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .realName(user.getRealName())
                .phone(user.getPhone())
                .email(user.getEmail())
                .status(user.getStatus())
                .build();
    }

    @Override
    public List<PendingUserVO> getPendingUsers() {
        return sysUserMapper.selectPendingUsers(0,100)
                .stream()
                .map(user -> PendingUserVO.builder()
                        .id(user.getId())
                        .username(user.getUsername())
                        .realName(user.getRealName())
                        .phone(user.getPhone())
                        .email(user.getEmail())
                        .status(user.getStatus())
                        .applyRoleCode(user.getApplyRoleCode())
                        .applyReason(user.getApplyReason())
                        .createTime(user.getCreateTime())
                        .build())
                .toList();
    }
    @Override public com.johnny.hotel.pagination.PageResult<PendingUserVO> getPendingUsers(Integer page,Integer size){var w=pagination.window(page,size,true);var items=sysUserMapper.selectPendingUsers(w.offset(),pagination.limit(w)).stream().map(user->PendingUserVO.builder().id(user.getId()).username(user.getUsername()).realName(user.getRealName()).phone(user.getPhone()).email(user.getEmail()).status(user.getStatus()).applyRoleCode(user.getApplyRoleCode()).applyReason(user.getApplyReason()).createTime(user.getCreateTime()).build()).toList();return pagination.result(w,items,sysUserMapper.countPendingUsers());}
    private boolean canApprove(String approverRole, String applyRoleCode) {
        return switch (approverRole) {
            case "HR_ADMIN" -> "STAFF".equals(applyRoleCode);
            case "MANAGER" -> "STAFF".equals(applyRoleCode)
                    || "HR_ADMIN".equals(applyRoleCode);
            case "OWNER" -> "STAFF".equals(applyRoleCode)
                    || "HR_ADMIN".equals(applyRoleCode)
                    || "FINANCE".equals(applyRoleCode)
                    || "MANAGER".equals(applyRoleCode);
            case "SUPER_ADMIN" -> true;
            default -> false;
        };
    }
    private void checkApprovalPermission(Long currentUserId, String applyRoleCode) {
        List<SysRole> approverRoles = sysRoleMapper.selectRolesByUserId(currentUserId);

        boolean allowed = approverRoles.stream()
                .anyMatch(role -> canApprove(role.getRoleCode(), applyRoleCode));

        if (!allowed) {
            throw new BusinessException("You do not have permission to approve this application");
        }
    }

    @Override
    @Transactional
    public void approveUser(Long userId, Long currentUserId) {
        SysUser user = sysUserMapper.selectById(userId);

        if (user == null) {
            throw new BusinessException("User does not exist");
        }

        if (user.getStatus() == null || user.getStatus() != UserStatus.PENDING.getCode()) {
            throw new BusinessException("User is not pending approval");
        }

        String applyRoleCode = user.getApplyRoleCode();

        if (applyRoleCode == null || applyRoleCode.isBlank()) {
            throw new BusinessException("Applied role is missing");
        }

        checkApprovalPermission(currentUserId, applyRoleCode);

        SysRole role = sysRoleMapper.selectByRoleCode(applyRoleCode);

        if (role == null) {
            throw new BusinessException("Applied role does not exist");
        }

        sysUserMapper.updateUserStatus(userId, UserStatus.ACTIVE.getCode(), currentUserId);

        sysUserRoleMapper.insertUserRole(userId, role.getId());
        sysAuditLogMapper.insert(SysAuditLog.builder()
                .operatorId(currentUserId)
                .targetUserId(userId)
                .action("APPROVE_USER")
                .detail("Approved user application for role: " + applyRoleCode)
                .build());
        if ("OWNER".equals(applyRoleCode) || "SUPER_ADMIN".equals(applyRoleCode))
            pricingBootstrap.ensureDefaultTemplate(userId);
    }

    @Override
    @Transactional
    public void rejectUser(Long userId, Long currentUserId) {
        SysUser user = sysUserMapper.selectById(userId);

        if (user == null) {
            throw new BusinessException("User does not exist");
        }

        if (user.getStatus() == null || user.getStatus() != UserStatus.PENDING.getCode()) {
            throw new BusinessException("User is not pending approval");
        }

        String applyRoleCode = user.getApplyRoleCode();

        if (applyRoleCode == null || applyRoleCode.isBlank()) {
            throw new BusinessException("Applied role is missing");
        }

        checkApprovalPermission(currentUserId, applyRoleCode);

        sysUserMapper.updateUserStatus(userId, UserStatus.REJECTED.getCode(), currentUserId);
        sysAuditLogMapper.insert(SysAuditLog.builder()
                .operatorId(currentUserId)
                .targetUserId(userId)
                .action("REJECT_USER")
                .detail("Rejected user application for role: " + applyRoleCode)
                .build());
    }
    private boolean canManage(String operatorRole, String targetRole) {
        return switch (operatorRole) {
            case "HR_ADMIN" -> "STAFF".equals(targetRole);
            case "MANAGER" -> "STAFF".equals(targetRole)
                    || "HR_ADMIN".equals(targetRole);
            case "OWNER" -> "STAFF".equals(targetRole)
                    || "HR_ADMIN".equals(targetRole)
                    || "FINANCE".equals(targetRole)
                    || "MANAGER".equals(targetRole);
            case "SUPER_ADMIN" -> true;
            default -> false;
        };
    }
    private void checkUserManagePermission(Long currentUserId, Long targetUserId) {
        List<SysRole> operatorRoles = sysRoleMapper.selectRolesByUserId(currentUserId);
        List<SysRole> targetRoles = sysRoleMapper.selectRolesByUserId(targetUserId);

        boolean allowed = !targetRoles.isEmpty() && targetRoles.stream()
                .allMatch(targetRole ->
                        operatorRoles.stream()
                                .anyMatch(operatorRole ->
                                        canManage(operatorRole.getRoleCode(), targetRole.getRoleCode())
                                )
                );
        if (!allowed) {
            throw new BusinessException("You do not have permission to manage this user");
        }
    }
    @Transactional
    public void enableUser(Long userId, Long currentUserId) {
        SysUser user = sysUserMapper.selectById(userId);

        if (user == null) {
            throw new BusinessException("User does not exist");
        }

        checkUserManagePermission(currentUserId, userId);

        sysUserMapper.updateStatusOnly(userId, UserStatus.ACTIVE.getCode());
        sysAuditLogMapper.insert(SysAuditLog.builder()
                .operatorId(currentUserId)
                .targetUserId(userId)
                .action("ENABLE_USER")
                .detail("Enabled user account")
                .build());
        if (sysRoleMapper.selectRolesByUserId(userId).stream().map(SysRole::getRoleCode)
                .anyMatch(java.util.Set.of("OWNER", "SUPER_ADMIN")::contains))
            pricingBootstrap.ensureDefaultTemplate(userId);
    }
    @Transactional
    public void disableUser(Long userId, Long currentUserId) {
        organization.guard();
        if (organization.managed(userId) != null) {
            throw new BusinessException("Replace or remove the department manager before disabling this employee");
        }
        SysUser user = sysUserMapper.selectById(userId);

        if (user == null) {
            throw new BusinessException("User does not exist");
        }
        if (userId.equals(currentUserId)) {
            throw new BusinessException("Cannot disable your own account");
        }
        if ("system_night_audit".equalsIgnoreCase(user.getUsername())) {
            throw new BusinessException("System service account cannot be disabled");
        }

        checkUserManagePermission(currentUserId, userId);

        sysUserMapper.updateStatusOnly(userId, UserStatus.INACTIVE.getCode());
        sysAuditLogMapper.insert(SysAuditLog.builder()
                .operatorId(currentUserId)
                .targetUserId(userId)
                .action("DISABLE_USER")
                .detail("Disabled user account")
                .build());
    }
}
