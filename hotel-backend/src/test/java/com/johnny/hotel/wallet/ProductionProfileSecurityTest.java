package com.johnny.hotel.wallet;

import com.johnny.hotel.booking.deposit.DepositProviderRefundController;
import com.johnny.hotel.payment.MockPaymentProvider;
import com.johnny.hotel.payment.PaymentProviderRegistry;
import com.johnny.hotel.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@ActiveProfiles("prod")
class ProductionProfileSecurityTest extends WalletDevelopmentFixture {
    @Autowired ApplicationContext context;
    @Autowired PaymentProviderRegistry providers;
    @Autowired Environment environment;

    @Test
    void productionExcludesMockMoneyEndpointsAndUnsafeFlywayBaseline() {
        assertTrue(context.getBeansOfType(MockPaymentProvider.class).isEmpty());
        assertTrue(context.getBeansOfType(DepositProviderRefundController.class).isEmpty());
        assertThrows(BusinessException.class, () -> providers.require("MOCK"));
        assertEquals("false", environment.getProperty("spring.flyway.baseline-on-migrate"));
    }
}
