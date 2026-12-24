package com.johnny.hotel.task;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.*;
import java.time.LocalDateTime;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TaskRecord {
    private Long id, taskId, assignmentId, actorUserId;
    private Integer recordType;
    private String detail;
    private LocalDateTime createTime;

    @JsonProperty("detailCode")
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public String getDetailCode() {
        var resolved = TaskRecordDetailCatalog.resolve(recordType, assignmentId, detail);
        return resolved == null ? null : resolved.code();
    }

    @JsonProperty("detailParams")
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public Map<String, Object> getDetailParams() {
        var resolved = TaskRecordDetailCatalog.resolve(recordType, assignmentId, detail);
        return resolved == null ? null : resolved.params();
    }
}
