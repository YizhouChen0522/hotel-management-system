package com.johnny.hotel.wallet;

import com.johnny.hotel.ar.ArModels.AccountRequest;
import com.johnny.hotel.ar.ArService;
import com.johnny.hotel.financeexpense.ExpenseCategory;
import com.johnny.hotel.financeexpense.ExpenseCommands;
import com.johnny.hotel.financeexpense.HotelExpenseService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ArExpenseWorkbenchTest extends WalletDevelopmentFixture {
    @Autowired private ArService ar;
    @Autowired private HotelExpenseService expenses;

    @Test
    void arAccountFiltersAndPaginationRunInDatabase() throws Exception {
        as("OWNER");
        long first = createAccount("UAT Alpha", "COMPANY");
        createAccount("UAT Beta", "TRAVEL_AGENCY");

        var filtered = ar.accounts("ACTIVE", "COMPANY", "Alpha", 1, 1);
        assertEquals(1, filtered.getTotal());
        assertEquals(first, ((Number) filtered.getItems().get(0).get("id")).longValue());
        assertEquals("COMPANY", filtered.getItems().get(0).get("accountType"));
        assertEquals(0, new BigDecimal(filtered.getItems().get(0).get("outstanding").toString()).signum());

        var firstPage = ar.accounts(null, null, "UAT", 1, 1);
        var secondPage = ar.accounts(null, null, "UAT", 2, 1);
        assertEquals(2, firstPage.getTotal());
        assertTrue(firstPage.isHasNext());
        assertFalse(secondPage.isHasNext());

        SecurityContextHolder.clearContext();
        mvc.perform(get("/api/finance/ar/accounts").with(authentication(auth("HR_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/finance/ar/accounts").with(authentication(auth("CUSTOMER"))))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/finance/ar/accounts").with(authentication(auth("HR_ADMIN")))
                        .contentType("application/json")
                        .content("{\"accountType\":\"COMPANY\",\"name\":\"Denied UAT\",\"currency\":\"CNY\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/finance/ar/accounts/{id}/payments", first)
                        .with(authentication(auth("CUSTOMER")))
                        .contentType("application/json")
                        .content("{\"amount\":1,\"requestKey\":\"denied-ar-cash\",\"paymentMethod\":\"CASH\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void expenseApprovalRequiresSeparateAuthorizedActorAndReadIsScoped() throws Exception {
        var request = new ExpenseCommands.Create(
                new BigDecimal("23.50"), "CNY", ExpenseCategory.MAINTENANCE,
                "Workbench isolated test", null, LocalDate.now(hotelClock),
                null, null, null, null, UUID.randomUUID().toString());
        var created = expenses.create(request, uid("MANAGER"));
        assertEquals(0, created.getStatus());
        var submitted = expenses.submit(created.getId(),
                new ExpenseCommands.Action(UUID.randomUUID().toString(), "Review"), uid("MANAGER"));
        assertEquals(1, submitted.getStatus());

        var ownerView = expenses.query(null, null, 1, "MAINTENANCE", null, 1, 1, uid("OWNER"));
        assertEquals(1, ownerView.getTotal());
        assertEquals(created.getId(), ownerView.getItems().get(0).getId());
        var approved = expenses.approve(created.getId(),
                new ExpenseCommands.Action(UUID.randomUUID().toString(), null), uid("OWNER"));
        assertEquals(2, approved.getStatus());

        mvc.perform(get("/api/finance/expenses").with(authentication(auth("HR_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/finance/expenses/{id}", created.getId())
                        .with(authentication(auth("CUSTOMER"))))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/finance/expenses/{id}/approve", created.getId())
                        .with(authentication(auth("HR_ADMIN")))
                        .contentType("application/json")
                        .content("{\"requestKey\":\"denied-action-key\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/finance/expenses/{id}/pay", created.getId())
                        .with(authentication(auth("CUSTOMER")))
                        .contentType("application/json")
                        .content("{\"requestKey\":\"denied-cash-pay\",\"paymentMethod\":\"CASH\"}"))
                .andExpect(status().isForbidden());
    }

    private long createAccount(String name, String type) {
        return ar.create(AccountRequest.builder()
                .accountType(type)
                .name(name)
                .currency("CNY")
                .build()).getAccount().getId();
    }
}
