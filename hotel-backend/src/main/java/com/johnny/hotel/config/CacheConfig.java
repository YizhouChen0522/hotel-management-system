package com.johnny.hotel.config;

import com.johnny.hotel.businessdate.BusinessDateControl;
import com.johnny.hotel.cms.CmsBuilderModels;
import com.johnny.hotel.cms.CmsModels;
import com.johnny.hotel.vo.RoomRateVO;
import com.johnny.hotel.vo.RoomTypeVO;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.BatchStrategies;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.cache.RedisCacheWriter;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.JacksonJsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.data.redis.serializer.RedisSerializer;
import org.springframework.data.redis.serializer.StringRedisSerializer;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@Configuration
@EnableCaching
@EnableConfigurationProperties(HotelRedisProperties.class)
public class CacheConfig {

    public static final String ROOM_TYPE_DETAIL = "roomTypeDetail";
    public static final String ROOM_TYPE_LIST = "roomTypeList";
    public static final String ROOM_RATE_RANGE = "roomRateRange";
    public static final String CMS_BUILDER_PUBLIC_LIST = "cmsBuilderPublicList";
    public static final String CMS_BUILDER_PUBLIC_PAGE = "cmsBuilderPublicPage";
    public static final String CMS_PUBLIC_PAGE = "cmsPublicPage";
    public static final String CMS_PUBLIC_NAV = "cmsPublicNav";
    public static final String CMS_PUBLIC_PROMO = "cmsPublicPromo";
    public static final String CMS_PUBLIC_LOCATION = "cmsPublicLocation";
    public static final String CMS_PUBLIC_SCENES = "cmsPublicScenes";
    public static final String BUSINESS_DATE_CURRENT = "businessDateCurrent";

    @Bean
    public RedisCacheManager cacheManager(
            RedisConnectionFactory connectionFactory, HotelRedisProperties settings) {

        ObjectMapper mapper = JsonMapper.shared();

        RedisCacheConfiguration detailConfig = baseConfig(
                settings.getDetailTtl(), new JacksonJsonRedisSerializer<>(mapper, RoomTypeVO.class), settings.getPrefix());
        RedisCacheConfiguration listConfig = baseConfig(
                settings.getListTtl(), listSerializer(mapper, RoomTypeVO.class), settings.getPrefix());
        RedisCacheConfiguration rateConfig = baseConfig(
                settings.getRateTtl(), listSerializer(mapper, RoomRateVO.class), settings.getPrefix());

        RedisCacheConfiguration cmsBuilderListConfig = baseConfig(
                settings.getCmsTtl(), listSerializer(mapper, CmsBuilderModels.PublicSummary.class), settings.getPrefix());
        RedisCacheConfiguration cmsBuilderPageConfig = baseConfig(
                settings.getCmsTtl(), new JacksonJsonRedisSerializer<>(mapper, CmsBuilderModels.PublicPage.class), settings.getPrefix());
        RedisCacheConfiguration cmsPageConfig = baseConfig(
                settings.getCmsTtl(), new JacksonJsonRedisSerializer<>(mapper, CmsModels.PublicPage.class), settings.getPrefix());
        RedisCacheConfiguration cmsNavConfig = baseConfig(
                settings.getCmsTtl(), listSerializer(mapper, CmsModels.PublicNavigation.class), settings.getPrefix());
        RedisCacheConfiguration cmsPromoConfig = baseConfig(
                settings.getCmsTtl(), listSerializer(mapper, CmsModels.PublicPromotion.class), settings.getPrefix());
        RedisCacheConfiguration cmsLocationConfig = baseConfig(
                settings.getCmsTtl(), new JacksonJsonRedisSerializer<>(mapper, CmsModels.PublicLocation.class), settings.getPrefix());
        RedisCacheConfiguration cmsScenesConfig = baseConfig(
                settings.getCmsTtl(), listSerializer(mapper, CmsModels.PublicScene.class), settings.getPrefix());

        RedisCacheConfiguration businessDateConfig = baseConfig(
                settings.getTimeContextTtl(), new JacksonJsonRedisSerializer<>(mapper, BusinessDateControl.class), settings.getPrefix());

        // Redis 4 defaults to asynchronous writes. Wait for eviction completion after commit,
        // allowing failures to be handled locally instead of silently losing a future's error.
        var writer = RedisCacheWriter.create(connectionFactory,
                config -> config.batchStrategy(BatchStrategies.scan(256)).immediateWrites());
        return new ResilientRedisCacheManager(writer, detailConfig, Map.ofEntries(
                Map.entry(ROOM_TYPE_DETAIL, detailConfig),
                Map.entry(ROOM_TYPE_LIST, listConfig),
                Map.entry(ROOM_RATE_RANGE, rateConfig),
                Map.entry(CMS_BUILDER_PUBLIC_LIST, cmsBuilderListConfig),
                Map.entry(CMS_BUILDER_PUBLIC_PAGE, cmsBuilderPageConfig),
                Map.entry(CMS_PUBLIC_PAGE, cmsPageConfig),
                Map.entry(CMS_PUBLIC_NAV, cmsNavConfig),
                Map.entry(CMS_PUBLIC_PROMO, cmsPromoConfig),
                Map.entry(CMS_PUBLIC_LOCATION, cmsLocationConfig),
                Map.entry(CMS_PUBLIC_SCENES, cmsScenesConfig),
                Map.entry(BUSINESS_DATE_CURRENT, businessDateConfig)
        ));
    }

    private <T> RedisSerializer<List<T>> listSerializer(ObjectMapper mapper, Class<T> elementType) {
        JavaType type = mapper.getTypeFactory().constructCollectionType(List.class, elementType);
        return new JacksonJsonRedisSerializer<>(mapper, type);
    }

    private <T> RedisCacheConfiguration baseConfig(
            Duration ttl,
            RedisSerializer<T> valueSerializer, String prefix) {

        return RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(ttl)
                .disableCachingNullValues()
                .computePrefixWith(cacheName -> prefix + cacheName + ":")
                .serializeKeysWith(RedisSerializationContext.SerializationPair.fromSerializer(new StringRedisSerializer()))
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(valueSerializer));
    }
}
