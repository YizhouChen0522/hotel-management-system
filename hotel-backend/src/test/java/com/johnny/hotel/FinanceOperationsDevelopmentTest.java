package com.johnny.hotel;
import com.johnny.hotel.support.IsolatedWalletDatabase;
import com.johnny.hotel.businessdate.BusinessDateService;import com.johnny.hotel.finance.FinanceOperationsService;import com.johnny.hotel.invoice.FinanceReadService;import com.johnny.hotel.support.WalletDevelopmentGuard;import org.junit.jupiter.api.*;import org.junit.jupiter.api.condition.EnabledIfSystemProperty;import org.springframework.beans.factory.annotation.Autowired;import org.springframework.boot.test.context.SpringBootTest;import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;import org.springframework.security.core.authority.SimpleGrantedAuthority;import org.springframework.security.core.context.SecurityContextHolder;import org.springframework.test.context.*;import org.springframework.test.web.servlet.MockMvc;import java.util.*;import static org.junit.jupiter.api.Assertions.*;import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
@SpringBootTest(classes=HotelBackendApplication.class,webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"hotel.wallet.isolated.fixture=true","hotel.time.reconciliation.enabled=false","spring.cache.type=none","logging.level.org.springframework=WARN"}) @AutoConfigureMockMvc @EnabledIfSystemProperty(named="hotel.wallet.dev.tests",matches="true")
class FinanceOperationsDevelopmentTest {
 @DynamicPropertySource static void props(DynamicPropertyRegistry r){var e=WalletDevelopmentGuard.settings();r.add("spring.datasource.url",IsolatedWalletDatabase::url);r.add("spring.datasource.username",()->e.get("DB_USERNAME"));r.add("spring.datasource.password",()->e.get("DB_PASSWORD"));r.add("spring.data.redis.password",()->e.get("REDIS_PASSWORD"));}
 @Autowired FinanceOperationsService service;@Autowired FinanceReadService reads;@Autowired BusinessDateService dates;@Autowired MockMvc mvc;@Autowired JdbcTemplate jdbc;
 @Autowired com.johnny.hotel.finance.FinanceWorkbenchService workbench;
 @Autowired com.johnny.hotel.service.SysUserService users;
 @BeforeEach
 void seedAuthorizedUsers() {
  for (String role : List.of("CUSTOMER", "STAFF", "HR_ADMIN", "MANAGER",
          "OWNER", "SUPER_ADMIN", "FINANCE")) {
   int existing = jdbc.queryForObject("""
           SELECT COUNT(*) FROM sys_user u
           JOIN sys_user_role ur ON ur.user_id = u.id
           JOIN sys_role r ON r.id = ur.role_id
           WHERE u.status = 1 AND r.role_code = ?
           """, Integer.class, role);
   if (existing > 0) {
    continue;
   }
   String name = "finance_isolated_" + role.toLowerCase(Locale.ROOT);
   if (role.equals("CUSTOMER")) {
    var request = new com.johnny.hotel.dto.RegisterCustomerRequest();
    request.setUsername(name);
    request.setEmail(name + "@example.test");
    request.setPassword("test-only-password");
    request.setRealName("Finance test");
    users.registerCustomer(request);
   } else {
    var request = new com.johnny.hotel.dto.RegisterEmployeeRequest();
    request.setUsername(name);
    request.setEmail(name + "@example.test");
    request.setPassword("test-only-password");
    request.setRealName("Finance test");
    request.setApplyRoleCode(role.equals("SUPER_ADMIN") ? "STAFF" : role);
    long id = users.registerEmployee(request).getId();
    jdbc.update("UPDATE sys_user SET status=1 WHERE id=?", id);
    jdbc.update("""
            INSERT INTO sys_user_role(user_id, role_id)
            SELECT ?, id FROM sys_role WHERE role_code = ?
            """, id, role);
   }
  }
 }
 @Test void realMysqlQueriesExecuteWithDatabasePagination(){var d=dates.current().getBusinessDate();assertNotNull(service.dashboard(d.minusDays(30),d));assertNotNull(service.summaries(d.minusDays(30),d,1,20));assertNotNull(service.revenue(null,null,null,null,null,null,null,null,1,20));assertNotNull(service.movements(null,null,null,null,null,null,null,null,null,null,1,20));assertNotNull(service.exceptions(1,20));}
 @Test void endpointRoleBoundaryIsExact()throws Exception{var url="/api/finance/operations/dashboard?from=2026-01-01&to=2026-12-31";for(String role:List.of("FINANCE","OWNER","SUPER_ADMIN"))mvc.perform(get(url).with(authentication(auth(role)))).andExpect(status().isOk());for(String role:List.of("CUSTOMER","STAFF","HR_ADMIN","MANAGER"))mvc.perform(get(url).with(authentication(auth(role)))).andExpect(status().isForbidden());mvc.perform(get(url)).andExpect(status().isUnauthorized());}
 @Test void workbenchReadsCurrentBusinessDateAndPagesRefunds() throws Exception {
  var summary=workbench.overview();
  assertEquals(dates.current().getBusinessDate(),summary.businessDate());
  var refundPage=workbench.refunds(null,null,2,1);
  assertEquals(2,refundPage.getPage());
  assertTrue(refundPage.getItems().size()<=1);
  assertTrue(workbench.pendingSettlements(1,20).getTotal()>=0);
  for(String role:List.of("FINANCE","OWNER","SUPER_ADMIN")) {
   mvc.perform(get("/api/staff/finance/overview").with(authentication(auth(role))))
      .andExpect(status().isOk());
  }
  for(String role:List.of("CUSTOMER","STAFF","HR_ADMIN","MANAGER")) {
   mvc.perform(get("/api/staff/finance/overview").with(authentication(auth(role))))
      .andExpect(status().isForbidden());
  }
  for(String role:List.of("CUSTOMER","STAFF","HR_ADMIN")) {
   mvc.perform(get("/api/staff/finance/refunds").with(authentication(auth(role))))
      .andExpect(status().isForbidden());
  }
  for(String role:List.of("FINANCE","MANAGER","OWNER","SUPER_ADMIN")) {
   mvc.perform(get("/api/staff/finance/refunds?status=0&page=1&pageSize=1")
       .with(authentication(auth(role))))
       .andExpect(status().isOk())
       .andExpect(jsonPath("$.data.items").isArray());
  }
  for(String role:List.of("CUSTOMER","HR_ADMIN")) {
   mvc.perform(get("/api/cashier/drawers").with(authentication(auth(role))))
      .andExpect(status().isForbidden());
  }
  mvc.perform(get("/api/cashier/drawers?page=1&pageSize=20")
      .with(authentication(auth("STAFF"))))
      .andExpect(status().isOk());
  mvc.perform(get("/api/cashier/shifts/mine?page=1&pageSize=20")
      .with(authentication(auth("STAFF"))))
      .andExpect(status().isOk());
 }
 @Test void depositSettlementQueueIsPagedAndFinanceOnly() throws Exception {
  var first = workbench.settlements(null, null, null, 1, 1);
  assertEquals(1, first.getPage());
  assertTrue(first.getItems().size() <= 1);
  if (!first.getItems().isEmpty()) {
   var settlement = workbench.settlement(first.getItems().get(0).id());
   assertEquals(first.getItems().get(0).id(), settlement.id());
   var filtered = workbench.settlements(null, null, settlement.bookingId(), 1, 20);
   assertTrue(filtered.getItems().stream()
      .allMatch(row -> settlement.bookingId().equals(row.bookingId())));
  }
  for (String role : List.of("FINANCE", "OWNER", "SUPER_ADMIN")) {
   mvc.perform(get("/api/staff/finance/deposit-settlements?page=1&pageSize=1")
       .with(authentication(auth(role))))
       .andExpect(status().isOk())
       .andExpect(jsonPath("$.data.items").isArray());
  }
  for (String role : List.of("CUSTOMER", "STAFF", "HR_ADMIN", "MANAGER")) {
   mvc.perform(get("/api/staff/finance/deposit-settlements")
       .with(authentication(auth(role))))
       .andExpect(status().isForbidden());
  }
 }
@Test void legacyOperationalReadIsTypedPagedAndUsesTheSameFinanceBoundary()throws Exception{for(String domain:List.of("bookings","assignments","rooms","stays","guests","cleaning","inspections","work-orders","turnovers")){SecurityContextHolder.getContext().setAuthentication(financeAuth("FINANCE"));var result=reads.read(domain,1,20);assertEquals(1,result.getPage());assertTrue(result.getTotal()>=result.getItems().size());}SecurityContextHolder.clearContext();var url="/api/finance/operations/bookings?page=1&pageSize=20";for(String role:List.of("FINANCE","OWNER","SUPER_ADMIN"))mvc.perform(get(url).with(authentication(financeAuth(role)))).andExpect(status().isOk()).andExpect(jsonPath("$.data.items").isArray());for(String role:List.of("CUSTOMER","STAFF","HR_ADMIN","MANAGER"))mvc.perform(get(url).with(authentication(auth(role)))).andExpect(status().isForbidden());mvc.perform(get("/api/finance/operations/bookings?page=1&pageSize=101").with(authentication(financeAuth("FINANCE")))).andExpect(status().isBadRequest());}
 private UsernamePasswordAuthenticationToken auth(String role){var ids=jdbc.queryForList("SELECT u.id FROM sys_user u JOIN sys_user_role ur ON ur.user_id=u.id JOIN sys_role r ON r.id=ur.role_id WHERE u.status=1 AND r.role_code=? ORDER BY u.id LIMIT 1",Long.class,role);Long id=ids.isEmpty()?jdbc.queryForObject("SELECT id FROM sys_user WHERE status=1 ORDER BY id LIMIT 1",Long.class):ids.get(0);return token(role,id);}
 private UsernamePasswordAuthenticationToken financeAuth(String presentedRole){return auth(presentedRole);}
 private UsernamePasswordAuthenticationToken token(String role,Long id){var a=new UsernamePasswordAuthenticationToken("test","n/a",List.of(new SimpleGrantedAuthority("ROLE_"+role),new SimpleGrantedAuthority("SURFACE_PMS_INTERNAL")));a.setDetails(id);return a;}
}
