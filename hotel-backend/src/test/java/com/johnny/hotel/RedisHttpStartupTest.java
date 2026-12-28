package com.johnny.hotel;

import com.johnny.hotel.support.RedisMysqlTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(classes=HotelBackendApplication.class, webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties={"hotel.wallet.isolated.fixture=true","hotel.time.reconciliation.enabled=false",
                "hotel.payment.recovery.enabled=false","spring.flyway.clean-disabled=false",
                "debug=false","logging.level.org.springframework=WARN","logging.level.com.johnny=WARN",
                "logging.level.org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration=ERROR"})
@org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="hotel.mysql.tests",matches="true")
class RedisHttpStartupTest extends RedisMysqlTest {
    @Value("${local.server.port}") int port;
    @Autowired PasswordEncoder passwords;
    @Autowired ObjectMapper mapper;

    @Test void realHttpServerStartsAndPreservesHealthAndSecurityWhileLimitingLogin()throws Exception{
        var client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        String base="http://127.0.0.1:"+port;
        var health=client.send(HttpRequest.newBuilder(URI.create(base+"/api/health")).GET().build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,health.statusCode());assertTrue(health.body().contains("Backend is running"));
        for(int i=0;i<4;i++){
            var request=HttpRequest.newBuilder(URI.create(base+"/api/auth/login")).header("Content-Type","application/json")
                    .header("X-Forwarded-For","192.0.2."+i).POST(HttpRequest.BodyPublishers.ofString("{}")).build();
            var result=client.send(request,HttpResponse.BodyHandlers.ofString());assertEquals(i<3?400:429,result.statusCode());
        }
        var protectedResult=client.send(HttpRequest.newBuilder(URI.create(base+"/api/admin/room-types")).GET().build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(401,protectedResult.statusCode());
    }

    @Test void jwtRevocationFailsClosedDuringRedisOutageAndRecoversOverRealHttp()throws Exception{
        jdbc.update("UPDATE sys_user SET email=?,password=? WHERE id=2","http-redis@example.test",passwords.encode("test-only-password"));
        jdbc.update("UPDATE sys_user SET email=?,password=? WHERE id=4","http-redis-staff@example.test",passwords.encode("test-only-password"));
        var client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        String base="http://127.0.0.1:"+port;
        var login1=client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/login")).header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"http-redis@example.test\",\"password\":\"test-only-password\"}")).build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,login1.statusCode());
        String tokenRevoked=mapper.readTree(login1.body()).path("data").path("token").asString();
        var login2=client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/login")).header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"http-redis-staff@example.test\",\"password\":\"test-only-password\"}")).build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,login2.statusCode());
        String tokenValid=mapper.readTree(login2.body()).path("data").path("token").asString();
        assertNotEquals(tokenRevoked,tokenValid);

        assertEquals(200,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenRevoked).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
        assertEquals(200,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenValid).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());

        // Logout revokes tokenRevoked while keeping tokenValid active
        var logout=client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/logout")).header("Authorization","Bearer "+tokenRevoked).POST(HttpRequest.BodyPublishers.noBody()).build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,logout.statusCode());
        assertEquals(401,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenRevoked).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
        assertEquals(200,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenValid).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());

        // Redis outage: fail-closed rejects BOTH revoked and unrevoked JWTs on protected endpoints, while /api/health stays 200
        doThrow(new RedisConnectionFailureException("simulated redis outage")).when(connectionFactory).getConnection();
        try{
            assertEquals(401,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenRevoked).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
            assertEquals(401,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenValid).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
            assertEquals(200,client.send(HttpRequest.newBuilder(URI.create(base+"/api/health")).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
        }finally{
            reset(connectionFactory);
        }

        // Redis recovery: valid token resumes working (200), revoked token stays rejected (401)
        assertEquals(200,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenValid).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
        assertEquals(401,client.send(HttpRequest.newBuilder(URI.create(base+"/api/auth/me")).header("Authorization","Bearer "+tokenRevoked).GET().build(),HttpResponse.BodyHandlers.ofString()).statusCode());
    }
}
